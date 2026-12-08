const mongoose = require("mongoose");
const Category = require("../models/Category");
const Region = require("../models/Region");
const Place = require("../models/Place");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { slugify } = require("../utils/slugify");

const TAXONOMIES = {
  categories: { model: Category, placeField: "category", label: "Kateqoriya" },
  regions: { model: Region, placeField: "region", label: "Region" },
};

function getConfig(kind) {
  return TAXONOMIES[kind] || null;
}

async function uniqueSlug(Model, base, excludeId) {
  const root = slugify(base) || `item-${Date.now()}`;
  let slug = root;
  let suffix = 1;

  // eslint-disable-next-line no-await-in-loop
  while (await Model.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    suffix += 1;
    slug = `${root}-${suffix}`;
  }

  return slug;
}

function parsePayload(body, isCreate) {
  const value = {};
  const errors = [];

  if (body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) {
      errors.push("Ad 2-80 simvol arasında olmalıdır.");
    } else {
      value.name = name;
    }
  } else if (isCreate) {
    errors.push("Ad tələb olunur.");
  }

  if (body.slug !== undefined && String(body.slug).trim() !== "") {
    const slug = slugify(body.slug);
    if (!slug) {
      errors.push("Slug yalnız hərf, rəqəm və tiredən ibarət olmalıdır.");
    } else {
      value.slug = slug;
    }
  }

  if (body.icon !== undefined) {
    value.icon = String(body.icon || "").trim().slice(0, 40) || "📍";
  }

  if (body.order !== undefined && body.order !== "") {
    const order = Number(body.order);
    if (!Number.isInteger(order) || order < 0) {
      errors.push("Sıra 0 və ya müsbət tam ədəd olmalıdır.");
    } else {
      value.order = order;
    }
  }

  if (body.isActive !== undefined) {
    value.isActive =
      body.isActive === true || body.isActive === "true" || body.isActive === "1";
  }

  if (errors.length) {
    return { error: errors[0] };
  }

  return { value };
}

function listAdmin(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    const docs = await config.model.find().sort({ order: 1, name: 1 }).lean();
    const counts = await Place.aggregate([
      { $group: { _id: `$${config.placeField}`, count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((row) => [String(row._id), row.count]));

    const items = docs.map((doc) => ({
      ...doc,
      placeCount: countMap.get(String(doc._id)) || 0,
    }));

    return ok(res, { items, total: items.length }, `${config.label}lar.`);
  });
}

function create(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    const { error, value } = parsePayload(req.body || {}, true);
    if (error) {
      return fail(res, 400, error);
    }

    value.slug = value.slug
      ? await uniqueSlug(config.model, value.slug)
      : await uniqueSlug(config.model, value.name);

    if (value.order === undefined) {
      const last = await config.model.findOne().sort({ order: -1 }).select("order").lean();
      value.order = last ? Number(last.order) + 1 : 0;
    }

    try {
      const doc = await config.model.create(value);
      return ok(res, { item: doc }, `${config.label} əlavə edildi.`, 201);
    } catch (err) {
      if (err && err.code === 11000) {
        return fail(res, 409, "Bu ad və ya slug artıq mövcuddur.");
      }
      throw err;
    }
  });
}

function update(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return fail(res, 400, `Yanlış ${config.label.toLowerCase()} identifikatoru.`);
    }

    const doc = await config.model.findById(req.params.id);
    if (!doc) {
      return fail(res, 404, `${config.label} tapılmadı.`);
    }

    const { error, value } = parsePayload(req.body || {}, false);
    if (error) {
      return fail(res, 400, error);
    }

    if (value.slug && value.slug !== doc.slug) {
      value.slug = await uniqueSlug(config.model, value.slug, doc._id);
    }

    Object.assign(doc, value);

    try {
      await doc.save();
      return ok(res, { item: doc }, `${config.label} yeniləndi.`);
    } catch (err) {
      if (err && err.code === 11000) {
        return fail(res, 409, "Bu ad və ya slug artıq mövcuddur.");
      }
      throw err;
    }
  });
}

function remove(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return fail(res, 400, `Yanlış ${config.label.toLowerCase()} identifikatoru.`);
    }

    const doc = await config.model.findById(req.params.id);
    if (!doc) {
      return fail(res, 404, `${config.label} tapılmadı.`);
    }

    const usedBy = await Place.countDocuments({ [config.placeField]: doc._id });
    if (usedBy > 0) {
      const moveToId = String((req.body && req.body.moveToId) || "").trim();

      if (!moveToId) {
        return fail(
          res,
          409,
          `Bu ${config.label.toLowerCase()} ${usedBy} yerdə istifadə olunur. Əvvəlcə həmin yerləri başqa ${config.label.toLowerCase()}ya köçürün.`
        );
      }

      if (!mongoose.isValidObjectId(moveToId) || moveToId === String(doc._id)) {
        return fail(res, 400, "Köçürmə üçün düzgün hədəf seçin.");
      }

      const target = await config.model.findById(moveToId);
      if (!target) {
        return fail(res, 404, "Köçürmə üçün seçilmiş hədəf tapılmadı.");
      }

      await Place.updateMany(
        { [config.placeField]: doc._id },
        { $set: { [config.placeField]: target._id } }
      );
      await doc.deleteOne();

      return ok(res, null, `${config.label} silindi və yerlər köçürüldü.`);
    }

    await doc.deleteOne();
    return ok(res, null, `${config.label} silindi.`);
  });
}

function reorder(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return fail(res, 400, `Yanlış ${config.label.toLowerCase()} identifikatoru.`);
    }

    const doc = await config.model.findById(req.params.id);
    if (!doc) {
      return fail(res, 404, `${config.label} tapılmadı.`);
    }

    const direction = String(req.body.direction || "").trim();
    if (!["up", "down"].includes(direction)) {
      return fail(res, 400, "Sıralama istiqaməti 'up' və ya 'down' olmalıdır.");
    }

    const neighbor = await config.model
      .findOne(
        direction === "up"
          ? { order: { $lt: doc.order } }
          : { order: { $gt: doc.order } }
      )
      .sort({ order: direction === "up" ? -1 : 1 });

    if (!neighbor) {
      return ok(res, { item: doc }, `${config.label} artıq sıranın sonundadır.`);
    }

    const currentOrder = doc.order;
    doc.order = neighbor.order;
    neighbor.order = currentOrder;
    await Promise.all([doc.save(), neighbor.save()]);

    return ok(res, { item: doc }, `${config.label} sırası dəyişdirildi.`);
  });
}

function listPublic(kind) {
  const config = getConfig(kind);
  if (!config) {
    return (req, res) => fail(res, 404, "Belə bir siyahı yoxdur.");
  }

  return asyncHandler(async (req, res) => {
    const items = await config.model
      .find({ isActive: true })
      .sort({ order: 1, name: 1 })
      .lean();

    return ok(res, { items, total: items.length }, `${config.label}lar.`);
  });
}

module.exports = {
  listAdmin,
  create,
  update,
  remove,
  reorder,
  listPublic,
};
