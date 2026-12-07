const mongoose = require("mongoose");
const Place = require("../models/Place");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

async function findActivePlaceBySlug(slug) {
  return Place.findOne({ slug, isActive: true });
}

const listByPlace = asyncHandler(async (req, res) => {
  const place = await findActivePlaceBySlug(req.params.slug);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const reviews = await Review.find({ place: place._id })
    .sort({ createdAt: -1 })
    .populate("user", "name");

  const averageRating = await place.getAverageRating();

  return ok(res, { reviews, averageRating }, "Yerin rəyləri.");
});

const listMine = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ user: req.session.userId })
    .sort({ createdAt: -1 })
    .populate("place", "title slug images region");

  const items = reviews.filter((review) => Boolean(review.place));

  return ok(res, { items, total: items.length }, "Rəyləriniz.");
});

const createForPlace = asyncHandler(async (req, res) => {
  const place = await findActivePlaceBySlug(req.params.slug);
  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const existing = await Review.findOne({ place: place._id, user: req.session.userId });
  if (existing) {
    return fail(res, 409, "Siz bu yerə artıq rəy yazmısınız.");
  }

  const review = await Review.create({
    place: place._id,
    user: req.session.userId,
    rating: req.body.rating,
    comment: req.body.comment,
  });

  await review.populate("user", "name");

  return ok(res, { review }, "Rəyiniz əlavə edildi.", 201);
});

const update = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rəy identifikatoru.");
  }

  const review = await Review.findById(req.params.id);
  if (!review) {
    return fail(res, 404, "Rəy tapılmadı.");
  }
  if (review.user.toString() !== req.session.userId) {
    return fail(res, 403, "Yalnız öz rəyinizi redaktə edə bilərsiniz.");
  }

  review.rating = req.body.rating;
  review.comment = req.body.comment;
  await review.save();
  await review.populate("user", "name");

  return ok(res, { review }, "Rəy yeniləndi.");
});

const remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 400, "Yanlış rəy identifikatoru.");
  }

  const review = await Review.findById(req.params.id);
  if (!review) {
    return fail(res, 404, "Rəy tapılmadı.");
  }
  if (review.user.toString() !== req.session.userId) {
    return fail(res, 403, "Yalnız öz rəyinizi silə bilərsiniz.");
  }

  await review.deleteOne();

  return ok(res, null, "Rəy silindi.");
});

module.exports = { listByPlace, listMine, createForPlace, update, remove };
