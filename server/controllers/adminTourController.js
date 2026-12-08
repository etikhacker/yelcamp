const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const Tour = require("../models/Tour");
const Place = require("../models/Place");
const Category = require("../models/Category");
const Booking = require("../models/Booking");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { slugify } = require("../utils/slugify");
const { resolveTaxonomy } = require("./placeController");

const UPLOAD_DIR = path.join(__dirname, "..", "..", "public", "uploads", "tours");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DIFFICULTIES = ["asan", "orta", "cetin"];

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function regex(value) {
  return new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function toBoolean(value) {
  return value === true || value === "true" || value === "1";
}

function parseArrayField(value) {
  if (value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value;
  }
  const text = String(value).trim();
  if (!text) {
    return [];
  }
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }
  return text
    .split(/,|\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseStringList(value) {
  if (value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  const text = String(value).trim();
  if (!text) {
    return [];
  }
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch (error) {
      // Fall through to line splitting.
    }
  }
  return text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function uniqueSlug(base, excludeId) {
  const root = slugify(base) || `tur-${Date.now()}`;
  let slug = root;
  let suffix = 1;

  // eslint-disable-next-line no-await-in-loop
  while (await Tour.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    suffix += 1;
    slug = `${root}-${suffix}`;
  }

  return slug;
}

async function readTourPayload(body, isCreate) {
  const value = {};
  const errors = [];
  const source = body || {};

  if (source.title !== undefined) {
    const title = String(source.title || "").trim();
    if (title.length < 2 || title.length > 160) {
      errors.push("Tur adı 2-160 simvol arasında olmalıdır.");
    } else {
      value.title = title;
    }
  } else if (isCreate) {
    errors.push("Tur adı tələb olunur.");
  }

  if (source.description !== undefined) {
    const description = String(source.description || "").trim();
    if (description.length < 10 || description.length > 5000) {
      errors.push("Təsvir 10-5000 simvol arasında olmalıdır.");
    } else {
      value.description = description;
    }
  } else if (isCreate) {
    errors.push("Təsvir tələb olunur.");
  }

  const categoryValue = source.category !== undefined ? source.category : source.categoryId;
  if (categoryValue !== undefined && String(categoryValue).trim() !== "") {
    const category = await resolveTaxonomy(Category, categoryValue);
    if (!category) {
      errors.push("Kateqoriya düzgün seçilməyib.");
    } else {
      value.category = category._id;
    }
  } else if (isCreate) {
    errors.push("Kateqoriya tələb olunur.");
  }

  if (source.durationDays !== undefined) {
    const durationDays = Number(source.durationDays);
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 60) {
      errors.push("Müddət 1-60 gün arasında tam ədəd olmalıdır.");
    } else {
      value.durationDays = durationDays;
    }
  } else if (isCreate) {
    errors.push("Müddət tələb olunur.");
  }

  if (source.price !== undefined) {
    const price = Number(source.price);
    if (!Number.isFinite(price) || price < 0) {
      errors.push("Qiymət mənfi ola bilməz.");
    } else {
      value.price = price;
    }
  } else if (isCreate) {
    value.price = 0;
  }

  if (source.capacity !== undefined) {
    const capacity = Number(source.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
      errors.push("Tutum 1-100 arasında tam ədəd olmalıdır.");
    } else {
      value.capacity = capacity;
    }
  } else if (isCreate) {
    value.capacity = 20;
  }

  if (source.difficulty !== undefined) {
    const difficulty = String(source.difficulty || "").trim().toLowerCase();
    const normalized = difficulty
      .replace(/ə/g, "e")
      .replace(/ç/g, "c")
      .replace(/ı/g, "i");
    const resolved = DIFFICULTIES.includes(normalized)
      ? normalized
      : DIFFICULTIES.includes(difficulty)
        ? difficulty
        : null;
    if (!resolved) {
      errors.push("Çətinlik 'asan', 'orta' və ya 'cetin' olmalıdır.");
    } else {
      value.difficulty = resolved;
    }
  }

  if (source.places !== undefined) {
    const raw = parseArrayField(source.places) || [];
    const ids = raw
      .map((item) => String(item && item._id ? item._id : item).trim())
      .filter(Boolean);

    if (ids.some((id) => !mongoose.isValidObjectId(id))) {
      errors.push("Seçilmiş yerlərdən biri yanlışdır.");
    } else if (ids.length) {
      const unique = [...new Set(ids)];
      const found = await Place.countDocuments({ _id: { $in: unique } });
      if (found !== unique.length) {
        errors.push("Seçilmiş yerlərdən biri tapılmadı.");
      } else {
        value.places = unique;
      }
    } else {
      value.places = [];
    }
  }

  if (source.includes !== undefined) {
    value.includes = (parseStringList(source.includes) || []).slice(0, 30).map((item) => item.slice(0, 200));
  }

  if (source.excludes !== undefined) {
    value.excludes = (parseStringList(source.excludes) || []).slice(0, 30).map((item) => item.slice(0, 200));
  }

  if (source.itinerary !== undefined) {
    const raw = parseArrayField(source.itinerary) || [];
    const items = [];
    raw.forEach((entry, index) => {
      if (!entry) {
        return;
      }
      const title = String(entry.title || "").trim();
      const description = String(entry.description || "").trim();
      if (!title && !description) {
        return;
      }
      if (!title) {
        errors.push(`Proqramın ${index + 1}-ci günü üçün başlıq tələb olunur.`);
        return;
      }
      items.push({
        day: Number(entry.day) > 0 ? Number(entry.day) : index + 1,
        title: title.slice(0, 160),
        description: description.slice(0, 2000),
      });
    });
    value.itinerary = items.slice(0, 60);
  }

  if (source.departures !== undefined) {
    const raw = parseArrayField(source.departures) || [];
    const items = [];
    raw.forEach((entry, index) => {
      if (!entry) {
        return;
      }
      const date = new Date(entry.date);
      if (Number.isNaN(date.getTime())) {
        errors.push(`Tarix ${index + 1} düzgün deyil.`);
        return;
      }
      const seatsTotal = Number(entry.seatsTotal);
      const seatsBooked =
        entry.seatsBooked === undefined || entry.seatsBooked === "" ? 0 : Number(entry.seatsBooked);

      if (!Number.isInteger(seatsTotal) || seatsTotal < 1) {
        errors.push(`Tarix ${index + 1} üçün yer sayı müsbət tam ədəd olmalıdır.`);
        return;
      }
      if (!Number.isInteger(seatsBooked) || seatsBooked < 0 || seatsBooked > seatsTotal) {
        errors.push(`Tarix ${index + 1} üçün bron sayı 0 ilə ${seatsTotal} arasında olmalıdır.`);
        return;
      }

      items.push({ date, seatsTotal, seatsBooked });
    });
    value.departures = items.slice(0, 100);
  }

  if (source.isFeatured !== undefined) {
    value.isFeatured = toBoolean(source.isFeatured);
  }

  if (source.isActive !== undefined) {
    value.isActive = toBoolean(source.isActive);
  }

  if (errors.length) {
    return { error: errors[0] };
  }
  return { value };
}

function uploadedImages(files) {
  return (files || []).slice(0, 8).map((file) => ({
    url: `/uploads/tours/${file.filename}`,
    filename: file.filename,
  }));
}

function removeImageFiles(images) {
  for (const image of images || []) {
    if (image && image.filename) {
      fs.unlink(path.join(UPLOAD_DIR, image.filename), () => {});
    }
  }
}

const listTours = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "").trim();

  const filter = {};
  if (q) {
    filter.$or = [{ title: regex(q) }, { description: regex(q) }];
  }
  if (status === "active") {
    filter.isActive = true;
  } else if (status === "inactive") {
    filter.isActive = false;
  } else if (status === "featured") {
    filter.isFeatured = true;
  }

  const [items, total] = await Promise.all([
    Tour.find(filter)
      .sort({ isFeatured: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("category", "name slug icon"),
    Tour.countDocuments(filter),
  ]);

  return ok(
    res,
    { items, total, page, pages: Math.ceil(total / limit) || 1 },
    "Bütün tur paketləri."
  );
});

const getTour = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış tur identifikatoru.");
  }

  const tour = await Tour.findById(req.params.id)
    .populate("category", "name slug icon")
    .populate("places", "title slug images");

  if (!tour) {
    return fail(res, 404, "Tur paketi tapılmadı.");
  }

  return ok(res, { tour }, "Tur paketi məlumatı.");
});

const createTour = asyncHandler(async (req, res) => {
  const { error, value } = await readTourPayload(req.body || {}, true);
  if (error) {
    return fail(res, 400, error);
  }

  value.slug = await uniqueSlug(value.title);
  value.createdBy = req.session.userId;

  const images = uploadedImages(req.files);
  if (images.length) {
    value.images = images;
  }

  const tour = await Tour.create(value);
  await tour.populate("category", "name slug icon");

  return ok(res, { tour }, "Tur paketi əlavə edildi.", 201);
});

const updateTour = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış tur identifikatoru.");
  }

  const tour = await Tour.findById(req.params.id);
  if (!tour) {
    return fail(res, 404, "Tur paketi tapılmadı.");
  }

  const { error, value } = await readTourPayload(req.body || {}, false);
  if (error) {
    return fail(res, 400, error);
  }

  if (value.slug && value.slug !== tour.slug) {
    value.slug = await uniqueSlug(value.slug, tour._id);
  }

  Object.assign(tour, value);

  if (req.files && req.files.length) {
    removeImageFiles(tour.images);
    tour.images = uploadedImages(req.files);
  }

  await tour.save();
  await tour.populate("category", "name slug icon");

  return ok(res, { tour }, "Tur paketi yeniləndi.");
});

const deleteTour = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış tur identifikatoru.");
  }

  const bookingsCount = await Booking.countDocuments({ tour: req.params.id });
  if (bookingsCount > 0) {
    return fail(res, 409, "Bu tura bağlı rezervasiyalar var, tur silinə bilməz.");
  }

  const tour = await Tour.findById(req.params.id);
  if (!tour) {
    return fail(res, 404, "Tur paketi tapılmadı.");
  }

  removeImageFiles(tour.images);
  await tour.deleteOne();

  return ok(res, null, "Tur paketi silindi.");
});

const setActive = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış tur identifikatoru.");
  }

  const tour = await Tour.findById(req.params.id);
  if (!tour) {
    return fail(res, 404, "Tur paketi tapılmadı.");
  }

  tour.isActive = toBoolean(req.body.isActive);
  await tour.save();

  return ok(res, { tour }, tour.isActive ? "Tur aktiv edildi." : "Tur deaktiv edildi.");
});

const setFeatured = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış tur identifikatoru.");
  }

  const tour = await Tour.findById(req.params.id);
  if (!tour) {
    return fail(res, 404, "Tur paketi tapılmadı.");
  }

  tour.isFeatured = toBoolean(req.body.isFeatured);
  await tour.save();

  return ok(res, { tour }, tour.isFeatured ? "Tur önə çıxarıldı." : "Tur önə çıxarılmadı.");
});

module.exports = {
  listTours,
  getTour,
  createTour,
  updateTour,
  deleteTour,
  setActive,
  setFeatured,
  UPLOAD_DIR,
  DIFFICULTIES,
};
