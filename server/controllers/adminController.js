const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const Place = require("../models/Place");
const Booking = require("../models/Booking");
const User = require("../models/User");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const UPLOAD_DIR = path.join(__dirname, "..", "..", "public", "uploads", "places");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function regex(value) {
  return new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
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

function readPlacePayload(body, isCreate) {
  const value = {};
  const errors = [];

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

  if (body.region !== undefined) {
    const region = String(body.region || "").trim();
    if (region.length < 2 || region.length > 100) {
      errors.push("Region 2-100 simvol arasında olmalıdır.");
    } else {
      value.region = region;
    }
  } else if (isCreate) {
    errors.push("Region tələb olunur.");
  }

  if (body.category !== undefined) {
    const category = String(body.category || "").trim();
    if (!Place.CATEGORIES.includes(category)) {
      errors.push("Kateqoriya düzgün seçilməyib.");
    } else {
      value.category = category;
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

  if (body.isActive !== undefined) {
    value.isActive =
      body.isActive === true || body.isActive === "true" || body.isActive === "1";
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

  const filter = {};
  if (q) {
    filter.$or = [{ title: regex(q) }, { region: regex(q) }, { category: regex(q) }];
  }

  const [items, total] = await Promise.all([
    Place.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Place.countDocuments(filter),
  ]);

  return ok(
    res,
    {
      items,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      categories: Place.CATEGORIES,
    },
    "Bütün yerlər."
  );
});

const createPlace = asyncHandler(async (req, res) => {
  const { error, value } = readPlacePayload(req.body || {}, true);
  if (error) {
    return fail(res, 400, error);
  }

  const images = (req.files || []).slice(0, 5).map((file) => ({
    url: `/uploads/places/${file.filename}`,
    filename: file.filename,
  }));
  if (images.length) {
    value.images = images;
  }

  value.createdBy = req.session.userId;

  const place = await Place.create(value);
  return ok(res, { place }, "Yer əlavə edildi.", 201);
});

const updatePlace = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const place = await Place.findById(req.params.id);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const { error, value } = readPlacePayload(req.body || {}, false);
  if (error) {
    return fail(res, 400, error);
  }

  Object.assign(place, value);

  if (req.files && req.files.length) {
    // Remove old uploaded files best-effort.
    for (const image of place.images || []) {
      if (image.filename) {
        const filePath = path.join(UPLOAD_DIR, image.filename);
        fs.unlink(filePath, () => {});
      }
    }
    place.images = req.files.slice(0, 5).map((file) => ({
      url: `/uploads/places/${file.filename}`,
      filename: file.filename,
    }));
  }

  await place.save();
  return ok(res, { place }, "Yer yeniləndi.");
});

const deletePlace = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const bookingsCount = await Booking.countDocuments({ place: req.params.id });
  if (bookingsCount > 0) {
    return fail(res, 409, "Bu yerə bağlı rezervasiyalar var, yer silinə bilməz.");
  }

  const place = await Place.findById(req.params.id);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  for (const image of place.images || []) {
    if (image.filename) {
      fs.unlink(path.join(UPLOAD_DIR, image.filename), () => {});
    }
  }

  await place.deleteOne();
  return ok(res, null, "Yer silindi.");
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
    .populate("user", "name email");

  if (q) {
    const needle = q.toLowerCase();
    bookings = bookings.filter((booking) => {
      const placeTitle = booking.place ? booking.place.title || "" : "";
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
  listUsers,
  updateUserRole,
  updateUserBlock,
  listBookings,
  updateBookingStatus,
  listReviews,
  deleteReview,
  UPLOAD_DIR,
};