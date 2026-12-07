const Place = require("../models/Place");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const SORT_STAGES = {
  price: { ticketPrice: 1, createdAt: -1 },
  rating: { averageRating: -1, reviewCount: -1, createdAt: -1 },
  newest: { createdAt: -1 },
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const list = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 12;
  const sort = SORT_STAGES[req.query.sort] || SORT_STAGES.newest;

  const filter = { isActive: true };

  const q = String(req.query.q || "").trim();
  if (q) {
    const pattern = new RegExp(escapeRegExp(q), "i");
    filter.$or = [
      { title: pattern },
      { region: pattern },
      { description: pattern },
      { address: pattern },
    ];
  }

  const region = String(req.query.region || "").trim();
  if (region) {
    filter.region = new RegExp(`^${escapeRegExp(region)}$`, "i");
  }

  if (req.query.category) {
    filter.category = req.query.category;
  }

  const total = await Place.countDocuments(filter);
  const pages = Math.ceil(total / limit);
  const skip = (page - 1) * limit;

  const items = await Place.aggregate([
    { $match: filter },
    {
      $lookup: {
        from: "reviews",
        localField: "_id",
        foreignField: "place",
        as: "placeReviews",
      },
    },
    {
      $addFields: {
        averageRating: {
          $ifNull: [{ $round: [{ $avg: "$placeReviews.rating" }, 1] }, 0],
        },
        reviewCount: { $size: "$placeReviews" },
      },
    },
    { $project: { placeReviews: 0 } },
    { $sort: sort },
    { $skip: skip },
    { $limit: limit },
  ]);

  return ok(
    res,
    { items, total, page, pages },
    "Yerlərin siyahısı."
  );
});

const getBySlug = asyncHandler(async (req, res) => {
  const place = await Place.findOne({ slug: req.params.slug, isActive: true }).populate(
    "createdBy",
    "name"
  );

  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const reviews = await Review.find({ place: place._id })
    .sort({ createdAt: -1 })
    .populate("user", "name");

  const averageRating = await place.getAverageRating();

  return ok(
    res,
    { place: { ...place.toObject(), averageRating }, reviews },
    "Yer məlumatı."
  );
});

module.exports = { list, getBySlug };
