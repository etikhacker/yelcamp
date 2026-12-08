const mongoose = require("mongoose");
const Faq = require("../models/Faq");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

function parsePayload(body, isCreate) {
  const value = {};
  const errors = [];

  if (body.question !== undefined) {
    const question = String(body.question || "").trim();
    if (question.length < 4 || question.length > 200) {
      errors.push("Sual 4-200 simvol arasında olmalıdır.");
    } else {
      value.question = question;
    }
  } else if (isCreate) {
    errors.push("Sual tələb olunur.");
  }

  if (body.answer !== undefined) {
    const answer = String(body.answer || "").trim();
    if (answer.length < 4 || answer.length > 2000) {
      errors.push("Cavab 4-2000 simvol arasında olmalıdır.");
    } else {
      value.answer = answer;
    }
  } else if (isCreate) {
    errors.push("Cavab tələb olunur.");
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

const listPublic = asyncHandler(async (req, res) => {
  const items = await Faq.find({ isActive: true })
    .sort({ order: 1, createdAt: 1 })
    .select("question answer order")
    .lean();

  return ok(res, { items, total: items.length }, "Suallar.");
});

const listAdmin = asyncHandler(async (req, res) => {
  const items = await Faq.find().sort({ order: 1, createdAt: 1 }).lean();
  return ok(res, { items, total: items.length }, "Suallar.");
});

const create = asyncHandler(async (req, res) => {
  const { error, value } = parsePayload(req.body || {}, true);
  if (error) {
    return fail(res, 400, error);
  }

  if (value.order === undefined) {
    const last = await Faq.findOne().sort({ order: -1 }).select("order").lean();
    value.order = last ? Number(last.order) + 1 : 0;
  }

  const item = await Faq.create(value);
  return ok(res, { item }, "Sual əlavə edildi.", 201);
});

const update = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış sual identifikatoru.");
  }

  const item = await Faq.findById(req.params.id);
  if (!item) {
    return fail(res, 404, "Sual tapılmadı.");
  }

  const { error, value } = parsePayload(req.body || {}, false);
  if (error) {
    return fail(res, 400, error);
  }

  Object.assign(item, value);
  await item.save();

  return ok(res, { item }, "Sual yeniləndi.");
});

const remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış sual identifikatoru.");
  }

  const item = await Faq.findByIdAndDelete(req.params.id);
  if (!item) {
    return fail(res, 404, "Sual tapılmadı.");
  }

  return ok(res, null, "Sual silindi.");
});

const reorder = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış sual identifikatoru.");
  }

  const item = await Faq.findById(req.params.id);
  if (!item) {
    return fail(res, 404, "Sual tapılmadı.");
  }

  const direction = String(req.body.direction || "").trim();
  if (!["up", "down"].includes(direction)) {
    return fail(res, 400, "Sıralama istiqaməti 'up' və ya 'down' olmalıdır.");
  }

  const neighbor = await Faq.findOne(
    direction === "up" ? { order: { $lt: item.order } } : { order: { $gt: item.order } }
  ).sort({ order: direction === "up" ? -1 : 1 });

  if (!neighbor) {
    return ok(res, { item }, "Sual artıq sıranın sonundadır.");
  }

  const currentOrder = item.order;
  item.order = neighbor.order;
  neighbor.order = currentOrder;
  await Promise.all([item.save(), neighbor.save()]);

  return ok(res, { item }, "Sual sırası dəyişdirildi.");
});

module.exports = { listPublic, listAdmin, create, update, remove, reorder };
