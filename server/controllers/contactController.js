const mongoose = require("mongoose");
const Message = require("../models/Message");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUCCESS_MESSAGE = "Mesajınız göndərildi. Tezliklə cavab verəcəyik.";

function clean(value, maxLength) {
  return String(value === undefined || value === null ? "" : value)
    .trim()
    .slice(0, maxLength);
}

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function regex(value) {
  return new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

/* Public -------------------------------------------------------------- */

const create = asyncHandler(async (req, res) => {
  const body = req.body || {};

  // Honeypot: a real visitor never sees, let alone fills, this field.
  if (clean(body.website, 200)) {
    return ok(res, null, SUCCESS_MESSAGE, 201);
  }

  const name = clean(body.name, 80);
  const email = clean(body.email, 160).toLowerCase();
  const subject = clean(body.subject, 120);
  const message = clean(body.message, 3000);

  if (name.length < 2) {
    return fail(res, 400, "Ad ən azı 2 simvol olmalıdır.");
  }
  if (!EMAIL_PATTERN.test(email)) {
    return fail(res, 400, "Düzgün e-poçt ünvanı daxil edin.");
  }
  if (subject.length < 2) {
    return fail(res, 400, "Mövzu ən azı 2 simvol olmalıdır.");
  }
  if (message.length < 10) {
    return fail(res, 400, "Mesaj ən azı 10 simvol olmalıdır.");
  }

  const saved = await Message.create({
    name,
    email,
    subject,
    message,
    ip: req.ip || "",
  });

  return ok(res, { id: saved._id }, SUCCESS_MESSAGE, 201);
});

/* Admin --------------------------------------------------------------- */

const counts = asyncHandler(async (req, res) => {
  const [total, unread, replied] = await Promise.all([
    Message.countDocuments(),
    Message.countDocuments({ isRead: false }),
    Message.countDocuments({ isReplied: true }),
  ]);

  return ok(res, { total, unread, replied }, "Mesaj statistikası.");
});

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "").trim();

  const filter = {};
  if (status === "unread") {
    filter.isRead = false;
  } else if (status === "read") {
    filter.isRead = true;
  } else if (status === "replied") {
    filter.isReplied = true;
  }

  if (q) {
    const pattern = regex(q);
    filter.$or = [{ name: pattern }, { email: pattern }, { subject: pattern }, { message: pattern }];
  }

  const [items, total] = await Promise.all([
    Message.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Message.countDocuments(filter),
  ]);

  return ok(
    res,
    { items, total, page, pages: Math.ceil(total / limit) || 1 },
    "Mesajlar."
  );
});

async function findMessage(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    fail(res, 400, "Yanlış mesaj identifikatoru.");
    return null;
  }
  const message = await Message.findById(req.params.id);
  if (!message) {
    fail(res, 404, "Mesaj tapılmadı.");
    return null;
  }
  return message;
}

function toBoolean(value) {
  return value === true || value === "true" || value === "1" || value === 1;
}

const setRead = asyncHandler(async (req, res) => {
  const message = await findMessage(req, res);
  if (!message) {
    return undefined;
  }

  message.isRead = toBoolean(req.body.isRead);
  message.readAt = message.isRead ? message.readAt || new Date() : null;
  await message.save();

  return ok(res, { message }, message.isRead ? "Oxunmuş kimi işarələndi." : "Oxunmamış kimi işarələndi.");
});

const setReplied = asyncHandler(async (req, res) => {
  const message = await findMessage(req, res);
  if (!message) {
    return undefined;
  }

  message.isReplied = toBoolean(req.body.isReplied);
  message.repliedAt = message.isReplied ? new Date() : null;
  if (message.isReplied) {
    message.isRead = true;
    message.readAt = message.readAt || new Date();
  }
  await message.save();

  return ok(
    res,
    { message },
    message.isReplied ? "Cavab verildi kimi işarələndi." : "Cavab işarəsi götürüldü."
  );
});

const remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış mesaj identifikatoru.");
  }

  const message = await Message.findByIdAndDelete(req.params.id);
  if (!message) {
    return fail(res, 404, "Mesaj tapılmadı.");
  }

  return ok(res, null, "Mesaj silindi.");
});

module.exports = { create, counts, list, setRead, setReplied, remove };
