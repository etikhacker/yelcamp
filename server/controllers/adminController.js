const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const Place = require("../models/Place");
const Tour = require("../models/Tour");
const TourSeats = require("../utils/tourSeats");
const Category = require("../models/Category");
const Region = require("../models/Region");
const Booking = require("../models/Booking");
const User = require("../models/User");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { slugify } = require("../utils/slugify");

const UPLOAD_DIR = path.join(__dirname, "..", "..", "public", "uploads", "places");
const IMAGE_LIMIT = 8;
const PLACE_STATUSES = ["draft", "published", "archived"];
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function toBoolean(value) {
  return value === true || value === "true" || value === "1";
}

function uploadedImages(files) {
  return (files || []).map((file) => ({
    url: `/uploads/places/${file.filename}`,
    filename: file.filename,
    alt: "",
    isPrimary: false,
  }));
}

function removeUploadedFile(filename) {
  const safeName = path.basename(String(filename || ""));
  if (!safeName) {
    return;
  }
  fs.unlink(path.join(UPLOAD_DIR, safeName), () => {});
}

function discardUploads(files) {
  for (const file of files || []) {
    removeUploadedFile(file.filename);
  }
}

async function slugAvailable(slug, excludeId) {
  const filter = { slug };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }
  return !(await Place.exists(filter));
}

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function regex(value) {
  return new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

async function resolveTaxonomy(Model, value) {
  const term = String(value || "").trim();
  if (!term) {
    return null;
  }

  if (mongoose.isValidObjectId(term)) {
    const byId = await Model.findById(term);
    if (byId) {
      return byId;
    }
  }

  return Model.findOne({
    $or: [
      { slug: term.toLowerCase() },
      { name: new RegExp(`^${String(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    ],
  });
}

function toSafeUsers(users) {
  return users.map((user) => (typeof user.toSafeJSON === "function" ? user.toSafeJSON() : user));
}

/* Stats --------------------------------------------------------------- */

const stats = asyncHandler(async (req, res) => {
  const [usersCount, placesCount, bookingsCount, revenueAgg, recentBookings] =
    await Promise.all([
      User.countDocuments(),
      Place.countDocuments(),
      Booking.countDocuments(),
      Booking.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$totalPrice" } } },
      ]),
      Booking.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate("place", "title")
        .populate("tour", "title")
        .populate("user", "name email"),
    ]);

  return ok(
    res,
    {
      users: usersCount,
      places: placesCount,
      bookings: bookingsCount,
      revenue: revenueAgg[0] ? revenueAgg[0].total : 0,
      recentBookings,
    },
    "Statistika."
  );
});

/* Places -------------------------------------------------------------- */

async function readPlacePayload(body, isCreate) {
  const value = {};
  const errors = [];

  if (body.slug !== undefined) {
    const raw = String(body.slug || "").trim();
    if (raw) {
      const slug = slugify(raw);
      if (!slug) {
        errors.push("Slug yalnız hərf, rəqəm və tiredən ibarət olmalıdır.");
      } else {
        value.slug = slug.slice(0, 180);
      }
    }
  }

  if (body.status !== undefined && String(body.status).trim() !== "") {
    const status = String(body.status).trim().toLowerCase();
    if (!PLACE_STATUSES.includes(status)) {
      errors.push("Status 'draft', 'published' və ya 'archived' olmalıdır.");
    } else {
      value.status = status;
    }
  } else if (body.isActive !== undefined) {
    value.status = toBoolean(body.isActive) ? "published" : "archived";
  } else if (isCreate) {
    value.status = "published";
  }

  if (body.isFeatured !== undefined) {
    value.isFeatured = toBoolean(body.isFeatured);
  }

  if (body.title !== undefined) {
    const title = String(body.title || "").trim();
    if (title.length < 2 || title.length > 160) {
      errors.push("Yer adı 2-160 simvol arasında olmalıdır.");
    } else {
      value.title = title;
    }
  } else if (isCreate) {
    errors.push("Yer adı tələb olunur.");
  }

  const regionValue = body.region !== undefined ? body.region : body.regionId;
  if (regionValue !== undefined) {
    const region = await resolveTaxonomy(Region, regionValue);
    if (!region) {
      errors.push("Region düzgün seçilməyib.");
    } else {
      value.region = region._id;
    }
  } else if (isCreate) {
    errors.push("Region tələb olunur.");
  }

  const categoryValue = body.category !== undefined ? body.category : body.categoryId;
  if (categoryValue !== undefined) {
    const category = await resolveTaxonomy(Category, categoryValue);
    if (!category) {
      errors.push("Kateqoriya düzgün seçilməyib.");
    } else {
      value.category = category._id;
    }
  } else if (isCreate) {
    errors.push("Kateqoriya tələb olunur.");
  }

  if (body.description !== undefined) {
    const description = String(body.description || "").trim();
    if (description.length < 10 || description.length > 5000) {
      errors.push("Təsvir 10-5000 simvol arasında olmalıdır.");
    } else {
      value.description = description;
    }
  } else if (isCreate) {
    errors.push("Təsvir tələb olunur.");
  }

  if (body.ticketPrice !== undefined) {
    const ticketPrice = Number(body.ticketPrice);
    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      errors.push("Bilet qiyməti mənfi ola bilməz.");
    } else {
      value.ticketPrice = ticketPrice;
    }
  } else if (isCreate) {
    value.ticketPrice = 0;
  }

  if (body.address !== undefined) {
    value.address = String(body.address || "").trim().slice(0, 300);
  }

  if (body.lat !== undefined || body.lng !== undefined) {
    const lat = body.lat === "" || body.lat === undefined ? undefined : Number(body.lat);
    const lng = body.lng === "" || body.lng === undefined ? undefined : Number(body.lng);
    if (lat !== undefined && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
      errors.push("Enlik (-90..90) arasında olmalıdır.");
    } else if (lng !== undefined && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
      errors.push("Uzunluq (-180..180) arasında olmalıdır.");
    } else {
      value.location = {};
      if (lat !== undefined) value.location.lat = lat;
      if (lng !== undefined) value.location.lng = lng;
    }
  }

  if (errors.length) {
    return { error: errors[0] };
  }
  return { value };
}

const listPlaces = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "").trim();
  const deleted = String(req.query.deleted || "") === "true";

  const filter = { deletedAt: deleted ? { $ne: null } : null };
  if (PLACE_STATUSES.includes(status)) {
    filter.status = status;
  }
  if (q) {
    const pattern = regex(q);
    const [categoryIds, regionIds] = await Promise.all([
      Category.find({ name: pattern }).select("_id").lean(),
      Region.find({ name: pattern }).select("_id").lean(),
    ]);
    filter.$or = [
      { title: pattern },
      { category: { $in: categoryIds.map((item) => item._id) } },
      { region: { $in: regionIds.map((item) => item._id) } },
    ];
  }

  const [items, total] = await Promise.all([
    Place.find(filter)
      .sort(deleted ? { deletedAt: -1 } : { createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("category", "name slug icon")
      .populate("region", "name slug")
      .populate("updatedBy", "name email"),
    Place.countDocuments(filter),
  ]);

  return ok(
    res,
    { items, total, page, pages: Math.ceil(total / limit) || 1, deleted },
    deleted ? "Zibil qutusu." : "Bütün yerlər."
  );
});

const createPlace = asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (files.length > IMAGE_LIMIT) {
    discardUploads(files);
    return fail(res, 400, `Bir yerə maksimum ${IMAGE_LIMIT} şəkil əlavə etmək olar.`);
  }

  const { error, value } = await readPlacePayload(req.body || {}, true);
  if (error) {
    discardUploads(files);
    return fail(res, 400, error);
  }

  if (value.slug && !(await slugAvailable(value.slug))) {
    discardUploads(files);
    return fail(res, 409, "Bu slug artıq istifadə olunur.");
  }

  value.createdBy = req.session.userId;
  value.updatedBy = req.session.userId;

  const images = uploadedImages(files);
  if (images.length) {
    value.images = images;
  }

  try {
    const place = await Place.create(value);
    await place.populate([
      { path: "category", select: "name slug icon" },
      { path: "region", select: "name slug" },
      { path: "updatedBy", select: "name email" },
    ]);
    return ok(res, { place }, "Yer əlavə edildi.", 201);
  } catch (error) {
    discardUploads(files);
    if (error && error.code === 11000) {
      return fail(res, 409, "Bu slug artıq istifadə olunur.");
    }
    throw error;
  }
});

async function findPlaceForWrite(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    fail(res, 400, "Yanlış yer identifikatoru.");
    return null;
  }

  const place = await Place.findById(req.params.id);
  if (!place) {
    fail(res, 404, "Belə bir yer tapılmadı.");
    return null;
  }

  if (place.deletedAt) {
    fail(res, 409, "Zibil qutusundakı yeri redaktə etmək üçün əvvəlcə bərpa edin.");
    return null;
  }

  return place;
}

const updatePlace = asyncHandler(async (req, res) => {
  const files = req.files || [];
  const place = await findPlaceForWrite(req, res);
  if (!place) {
    discardUploads(files);
    return undefined;
  }

  const { error, value } = await readPlacePayload(req.body || {}, false);
  if (error) {
    discardUploads(files);
    return fail(res, 400, error);
  }

  if (value.slug && value.slug !== place.slug) {
    if (!(await slugAvailable(value.slug, place._id))) {
      discardUploads(files);
      return fail(res, 409, "Bu slug artıq istifadə olunur.");
    }

    // Keep the previous slug so old links can be redirected (301).
    const history = new Set(place.oldSlugs || []);
    if (place.slug) {
      history.add(place.slug);
    }
    history.delete(value.slug);
    place.oldSlugs = [...history].slice(-20);
  }

  if (files.length && (place.images || []).length + files.length > IMAGE_LIMIT) {
    discardUploads(files);
    return fail(
      res,
      400,
      `Şəkil sayı ${IMAGE_LIMIT}-dən çox ola bilməz. Hazırda ${(place.images || []).length} şəkil var.`
    );
  }

  Object.assign(place, value);

  if (files.length) {
    place.images.push(...uploadedImages(files));
  }

  place.updatedBy = req.session.userId;
  await place.save();
  await place.populate([
    { path: "category", select: "name slug icon" },
    { path: "region", select: "name slug" },
    { path: "updatedBy", select: "name email" },
  ]);
  return ok(res, { place }, "Yer yeniləndi.");
});

// Soft delete: the record stays in the trash and can be restored.
const deletePlace = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const place = await Place.findById(req.params.id);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  if (place.deletedAt) {
    return fail(res, 400, "Bu yer artıq zibil qutusundadır.");
  }

  place.deletedAt = new Date();
  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { place }, "Yer zibil qutusuna köçürüldü.");
});

const restorePlace = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const place = await Place.findById(req.params.id);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  place.deletedAt = null;
  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { place }, "Yer bərpa edildi.");
});

const setPlaceStatus = asyncHandler(async (req, res) => {
  const place = await findPlaceForWrite(req, res);
  if (!place) {
    return undefined;
  }

  const status = String(req.body.status || "").trim().toLowerCase();
  if (!PLACE_STATUSES.includes(status)) {
    return fail(res, 400, "Status 'draft', 'published' və ya 'archived' olmalıdır.");
  }

  place.status = status;
  if (req.body.isFeatured !== undefined) {
    place.isFeatured = toBoolean(req.body.isFeatured);
  }
  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { place }, "Yer statusu yeniləndi.");
});

const deletePlaceImage = asyncHandler(async (req, res) => {
  const place = await findPlaceForWrite(req, res);
  if (!place) {
    return undefined;
  }

  const filename = path.basename(String(req.params.filename || ""));
  const index = (place.images || []).findIndex((image) => image.filename === filename);
  if (!filename || index === -1) {
    return fail(res, 404, "Şəkil tapılmadı.");
  }

  const [removed] = place.images.splice(index, 1);
  if (removed.filename) {
    removeUploadedFile(removed.filename);
  }

  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { images: place.images }, "Şəkil silindi.");
});

const reorderPlaceImages = asyncHandler(async (req, res) => {
  const place = await findPlaceForWrite(req, res);
  if (!place) {
    return undefined;
  }

  const order = Array.isArray(req.body.order) ? req.body.order.map((item) => String(item)) : [];
  const images = place.images || [];

  const known = new Set(images.map((image) => image.filename));
  if (
    order.length !== images.length ||
    order.some((filename) => !known.has(filename)) ||
    new Set(order).size !== order.length
  ) {
    return fail(res, 400, "Sıralama üçün bütün şəkilləri bir dəfə göndərin.");
  }

  const byFilename = new Map(images.map((image) => [image.filename, image]));
  place.images = order.map((filename) => byFilename.get(filename));
  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { images: place.images }, "Şəkillərin sırası yeniləndi.");
});

const setPrimaryPlaceImage = asyncHandler(async (req, res) => {
  const place = await findPlaceForWrite(req, res);
  if (!place) {
    return undefined;
  }

  const filename = path.basename(String(req.params.filename || ""));
  const index = (place.images || []).findIndex((image) => image.filename === filename);
  if (!filename || index === -1) {
    return fail(res, 404, "Şəkil tapılmadı.");
  }

  const [picked] = place.images.splice(index, 1);
  picked.isPrimary = true;
  place.images.unshift(picked);
  place.updatedBy = req.session.userId;
  await place.save();

  return ok(res, { images: place.images }, "Əsas şəkil dəyişdirildi.");
});

const BULK_ACTIONS = ["publish", "draft", "archive", "feature", "unfeature", "delete", "restore", "category"];

const bulkUpdatePlaces = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map((id) => String(id)) : [];
  const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
  if (!validIds.length) {
    return fail(res, 400, "Ən azı bir yer seçin.");
  }

  const action = String(req.body.action || "").trim();
  if (!BULK_ACTIONS.includes(action)) {
    return fail(res, 400, "Naməlum toplu əməliyyat.");
  }

  let categoryId = null;
  if (action === "category") {
    const category = await resolveTaxonomy(Category, req.body.categoryId);
    if (!category) {
      return fail(res, 400, "Kateqoriya düzgün seçilməyib.");
    }
    categoryId = category._id;
  }

  const places = await Place.find({ _id: { $in: validIds } });
  if (!places.length) {
    return fail(res, 404, "Seçilmiş yerlər tapılmadı.");
  }

  for (const place of places) {
    switch (action) {
      case "publish":
        place.status = "published";
        break;
      case "draft":
        place.status = "draft";
        break;
      case "archive":
        place.status = "archived";
        break;
      case "feature":
        place.isFeatured = true;
        break;
      case "unfeature":
        place.isFeatured = false;
        break;
      case "delete":
        place.deletedAt = place.deletedAt || new Date();
        break;
      case "restore":
        place.deletedAt = null;
        break;
      case "category":
        place.category = categoryId;
        break;
      default:
        break;
    }
    place.updatedBy = req.session.userId;
    // eslint-disable-next-line no-await-in-loop
    await place.save();
  }

  return ok(res, { modified: places.length }, `${places.length} yer yeniləndi.`);
});

/* Users --------------------------------------------------------------- */


const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const q = String(req.query.q || "").trim();
  const roleFilter = String(req.query.role || "").trim();

  const filter = {};
  if (q) {
    filter.$or = [{ name: regex(q) }, { email: regex(q) }];
  }
  if (roleFilter && ["customer", "admin"].includes(roleFilter)) {
    filter.role = roleFilter;
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return ok(
    res,
    {
      items: toSafeUsers(items),
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    },
    "İstifadəçilər."
  );
});

const updateUserRole = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış istifadəçi identifikatoru.");
  }

  const role = String(req.body.role || "").trim();
  if (!["customer", "admin"].includes(role)) {
    return fail(res, 400, "Rolu yalnız 'customer' və ya 'admin' ola bilər.");
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return fail(res, 404, "İstifadəçi tapılmadı.");
  }

  if (req.params.id === req.session.userId && role !== "admin") {
    return fail(res, 400, "Öz admin rolunuzu endirə bilməzsiniz.");
  }

  user.role = role;
  await user.save();
  return ok(res, { user: user.toSafeJSON() }, "İstifadəçi rolu yeniləndi.");
});

const updateUserBlock = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış istifadəçi identifikatoru.");
  }

  const isBlocked =
    req.body.isBlocked === true ||
    req.body.isBlocked === "true" ||
    req.body.isBlocked === 1 ||
    req.body.blocked === true;

  const user = await User.findById(req.params.id);
  if (!user) {
    return fail(res, 404, "İstifadəçi tapılmadı.");
  }

  if (req.params.id === req.session.userId && isBlocked) {
    return fail(res, 400, "Öz hesabınızı bloklaya bilməzsiniz.");
  }

  user.isBlocked = isBlocked;
  await user.save();
  return ok(res, { user: user.toSafeJSON() }, "İstifadəçi statusu yeniləndi.");
});

/* Bookings ------------------------------------------------------------ */

const listBookings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const status = String(req.query.status || "").trim();
  const q = String(req.query.q || "").trim();

  const filter = {};
  if (status && ["pending", "paid", "failed", "cancelled"].includes(status)) {
    filter.status = status;
  }

  let bookings = await Booking.find(filter)
    .sort({ createdAt: -1 })
    .populate("place", "title region")
    .populate("tour", "title slug")
    .populate("user", "name email");

  if (q) {
    const needle = q.toLowerCase();
    bookings = bookings.filter((booking) => {
      const placeTitle = booking.place
        ? booking.place.title || ""
        : booking.tour
          ? booking.tour.title || ""
          : "";
      const userName = booking.user ? booking.user.name || "" : "";
      const userEmail = booking.user ? booking.user.email || "" : "";
      return (
        placeTitle.toLowerCase().includes(needle) ||
        userName.toLowerCase().includes(needle) ||
        userEmail.toLowerCase().includes(needle) ||
        String(booking._id).includes(needle)
      );
    });
  }

  const total = bookings.length;
  const paged = bookings.slice(skip, skip + limit);

  return ok(
    res,
    {
      bookings: paged,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    },
    "Bütün rezervasiyalar."
  );
});

const updateBookingStatus = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rezervasiya identifikatoru.");
  }

  const status = String(req.body.status || "").trim();
  if (!["pending", "paid", "failed", "cancelled"].includes(status)) {
    return fail(res, 400, "Yanlış status seçimi.");
  }

  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    return fail(res, 404, "Rezervasiya tapılmadı.");
  }

  if (
    status === "paid" &&
    booking.type === "tour" &&
    booking.seatsReleased &&
    booking.tour &&
    booking.departureId
  ) {
    const held = await TourSeats.holdSeats(
      Tour,
      booking.tour,
      booking.departureId,
      booking.peopleCount
    );
    if (!held) {
      return fail(res, 409, "Seçilmiş tur tarixi üçün yer qalmadı.");
    }
    booking.seatsReleased = false;
  }

  if (
    (status === "cancelled" || status === "failed") &&
    booking.type === "tour" &&
    booking.tour &&
    booking.departureId &&
    !booking.seatsReleased
  ) {
    await TourSeats.releaseSeats(Tour, booking.tour, booking.departureId, booking.peopleCount);
    booking.seatsReleased = true;
  }

  booking.status = status;
  if (status === "paid" && (!booking.payment || !booking.payment.transactionId)) {
    booking.payment = booking.payment || { method: "simulator" };
    booking.payment.transactionId = booking.payment.transactionId || "SIM-ADMIN";
    booking.payment.paidAt = booking.payment.paidAt || new Date();
  }
  await booking.save();

  return ok(res, { booking }, "Rezervasiya statusu yeniləndi.");
});

/* Reviews ------------------------------------------------------------- */

const listReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const q = String(req.query.q || "").trim();

  let reviews = await Review.find()
    .sort({ createdAt: -1 })
    .populate("place", "title region")
    .populate("user", "name email");

  if (q) {
    const needle = q.toLowerCase();
    reviews = reviews.filter((review) => {
      const comment = review.comment || "";
      const placeTitle = review.place ? review.place.title || "" : "";
      const userName = review.user ? review.user.name || "" : "";
      const userEmail = review.user ? review.user.email || "" : "";
      return (
        comment.toLowerCase().includes(needle) ||
        placeTitle.toLowerCase().includes(needle) ||
        userName.toLowerCase().includes(needle) ||
        userEmail.toLowerCase().includes(needle)
      );
    });
  }

  const total = reviews.length;
  const paged = reviews.slice(skip, skip + limit);

  return ok(
    res,
    {
      items: paged,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    },
    "Bütün rəylər."
  );
});

const deleteReview = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rəy identifikatoru.");
  }

  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) {
    return fail(res, 404, "Rəy tapılmadı.");
  }

  return ok(res, null, "Rəy silindi.");
});

module.exports = {
  stats,
  listPlaces,
  createPlace,
  updatePlace,
  deletePlace,
  restorePlace,
  setPlaceStatus,
  deletePlaceImage,
  reorderPlaceImages,
  setPrimaryPlaceImage,
  bulkUpdatePlaces,
  listUsers,
  updateUserRole,
  updateUserBlock,
  listBookings,
  updateBookingStatus,
  listReviews,
  deleteReview,
  UPLOAD_DIR,
};