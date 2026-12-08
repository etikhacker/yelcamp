const mongoose = require("mongoose");
const Favorite = require("../models/Favorite");
const Place = require("../models/Place");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const list = asyncHandler(async (req, res) => {
  const favorites = await Favorite.find({ user: req.session.userId })
    .sort({ createdAt: -1 })
    .populate({
      path: "place",
      select: "title slug region category images ticketPrice location",
      populate: [
        { path: "region", select: "name slug" },
        { path: "category", select: "name slug icon" },
      ],
    });

  const items = favorites.filter((favorite) => Boolean(favorite.place));

  return ok(res, { items, total: items.length }, "Seçilmiş yerlər.");
});

const add = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.placeId)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const place = await Place.findOne({ _id: req.params.placeId, isActive: true });
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const existing = await Favorite.findOne({
    user: req.session.userId,
    place: place._id,
  });
  if (existing) {
    return fail(res, 409, "Bu yer artıq seçilmişlərə əlavə edilib.");
  }

  await Favorite.create({ user: req.session.userId, place: place._id });

  return ok(res, { placeId: place._id }, "Yer seçilmişlərə əlavə edildi.", 201);
});

const remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.placeId)) {
    return fail(res, 400, "Yanlış yer identifikatoru.");
  }

  const favorite = await Favorite.findOneAndDelete({
    user: req.session.userId,
    place: req.params.placeId,
  });
  if (!favorite) {
    return fail(res, 404, "Bu yer seçilmişlərdə deyil.");
  }

  return ok(res, null, "Yer seçilmişlərdən çıxarıldı.");
});

module.exports = { list, add, remove };
