const mongoose = require("mongoose");
const crypto = require("crypto");
const Booking = require("../models/Booking");
const Place = require("../models/Place");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

function parseVisitDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function luhnValid(digits) {
  let sum = 0;
  const parity = digits.length % 2;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[i]);
    if (i % 2 === parity) {
      d *= 2;
      if (d > 9) {
        d -= 9;
      }
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function generateTransactionId() {
  return `SIM-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const create = asyncHandler(async (req, res) => {
  if (req.session.role !== "customer") {
    return fail(res, 403, "Rezervasiya yalnız müştərilər üçün mövcuddur.");
  }

  const placeId = String(req.body.placeId || "");
  if (!mongoose.isValidObjectId(placeId)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const place = await Place.findOne({ _id: placeId, isActive: true });
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const visitDate = parseVisitDate(req.body.visitDate);
  if (!visitDate) {
    return fail(res, 400, "Düzgün ziyarət tarixi seçin.");
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
  if (visitDate < startOfTomorrow) {
    return fail(res, 400, "Ziyarət tarixi bu gündən sonra olmalıdır.");
  }

  const peopleCount = Number(req.body.peopleCount);
  if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 20) {
    return fail(res, 400, "Qonaq sayı 1-20 arasında olmalıdır.");
  }

  const booking = await Booking.create({
    user: req.session.userId,
    place: place._id,
    visitDate,
    peopleCount,
    totalPrice: place.ticketPrice * peopleCount,
    status: "pending",
  });

  await booking.populate("place", "title slug region category images ticketPrice");

  return ok(res, { booking }, "Rezervasiya yaradıldı. Ödənişi tamamlayın.", 201);
});

const listMine = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.session.userId })
    .sort({ createdAt: -1 })
    .populate("place", "title slug region category images ticketPrice");

  return ok(res, { bookings }, "Rezervasiyalarınız.");
});

const getById = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rezervasiya identifikatoru.");
  }

  const booking = await Booking.findOne({
    _id: req.params.id,
    user: req.session.userId,
  }).populate("place", "title slug region category images ticketPrice address");

  if (!booking) {
    return fail(res, 404, "Rezervasiya tapılmadı.");
  }

  return ok(res, { booking }, "Rezervasiya məlumatları.");
});

const cancel = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rezervasiya identifikatoru.");
  }

  const booking = await Booking.findOne({
    _id: req.params.id,
    user: req.session.userId,
  });
  if (!booking) {
    return fail(res, 404, "Rezervasiya tapılmadı.");
  }
  if (booking.status === "cancelled") {
    return fail(res, 400, "Bu rezervasiya artıq ləğv edilib.");
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const isFutureVisit = new Date(booking.visitDate) >= startOfToday;
  if (booking.status !== "pending" && !isFutureVisit) {
    return fail(
      res,
      400,
      "Yalnız gözləyən və ya gələcək tarixli rezervasiyaları ləğv etmək olar."
    );
  }

  booking.status = "cancelled";
  await booking.save();

  return ok(res, { booking }, "Rezervasiya ləğv edildi.");
});

// Payment simulator. Card data is validated in memory and never stored or logged.
const SUCCESS_CARD = "4242424242424242";
const DECLINED_CARD = "4000000000000002";

const pay = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rezervasiya identifikatoru.");
  }

  const booking = await Booking.findOne({
    _id: req.params.id,
    user: req.session.userId,
  });
  if (!booking) {
    return fail(res, 404, "Rezervasiya tapılmadı.");
  }
  if (booking.status === "paid") {
    return fail(res, 400, "Bu rezervasiya artıq ödənilib.");
  }
  if (booking.status === "cancelled") {
    return fail(res, 400, "Ləğv edilmiş rezervasiya üçün ödəniş mümkün deyil.");
  }

  const cardNumber = String(req.body.cardNumber || "").replace(/\s+/g, "");
  const expiry = String(req.body.expiry || "").trim();
  const cvv = String(req.body.cvv || "").trim();

  // Format validation.
  if (!/^\d{16}$/.test(cardNumber)) {
    return fail(res, 400, "Kart nömrəsi 16 rəqəmdən ibarət olmalıdır.");
  }
  if (!luhnValid(cardNumber)) {
    return fail(res, 400, "Kart nömrəsi düzgün deyil (Luhn).");
  }

  const expiryMatch = expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!expiryMatch) {
    return fail(res, 400, "Son istifadə tarixi AA/İİ formatında olmalıdır.");
  }

  const expMonth = Number(expiryMatch[1]);
  const expYear = 2000 + Number(expiryMatch[2]);
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const isExpired =
    expYear < currentYear || (expYear === currentYear && expMonth < currentMonth);
  if (isExpired) {
    return fail(res, 400, "Kartın istifadə müddəti bitib.");
  }

  if (!/^\d{3,4}$/.test(cvv)) {
    return fail(res, 400, "CVV 3 və ya 4 rəqəm olmalıdır.");
  }

  // Only the two documented test cards are accepted.
  if (cardNumber !== SUCCESS_CARD && cardNumber !== DECLINED_CARD) {
    return fail(res, 400, "Yalnız test kartları qəbul edilir.");
  }

  // Artificial processing delay.
  await delay(1500);

  if (cardNumber === DECLINED_CARD) {
    booking.status = "failed";
    await booking.save();
    return fail(res, 400, "Kart rədd edildi. Yenidən cəhd edin.");
  }

  booking.status = "paid";
  booking.payment = {
    method: "simulator",
    transactionId: generateTransactionId(),
    paidAt: new Date(),
  };
  await booking.save();

  await booking.populate("place", "title slug region category images ticketPrice address");

  return ok(res, { booking }, "Ödəniş uğurla tamamlandı.");
});

module.exports = { create, listMine, getById, cancel, pay };