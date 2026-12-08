const mongoose = require("mongoose");
const Place = require("../models/Place");
const Category = require("../models/Category");
const Region = require("../models/Region");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const SORT_STAGES = {
  price: { ticketPrice: 1, createdAt: -1 },
  newest: { createdAt: -1 },
};

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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
      { name: new RegExp(`^${escapeRegExp(term)}$`, "i") },
    ],
  });
}

const POPULATE_TAXONOMY = [
  { path: "category", select: "name slug" },
  { path: "region", select: "name slug" },
];

async function ratingMapFor(ids) {
  if (!ids.length) {
    return new Map();
  }

  const rows = await Review.aggregate([
    { $match: { place: { $in: ids } } },
    { $group: { _id: "$place", average: { $avg: "$rating" } } },
  ]);

  return new Map(rows.map((row) => [String(row._id), Math.round(row.average * 10) / 10]));
}

const list = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const skip = (page - 1) * limit;
  const sortKey = SORT_STAGES[req.query.sort] ? req.query.sort : "newest";

  const filter = { isActive: true, deletedAt: null };

  const q = String(req.query.q || "").trim();
  if (q) {
    const pattern = new RegExp(escapeRegExp(q), "i");
    const [categoryIds, regionIds] = await Promise.all([
      Category.find({ name: pattern }).select("_id").lean(),
      Region.find({ name: pattern }).select("_id").lean(),
    ]);

    filter.$or = [
      { title: pattern },
      { description: pattern },
      { address: pattern },
      { category: { $in: categoryIds.map((item) => item._id) } },
      { region: { $in: regionIds.map((item) => item._id) } },
    ];
  }

  const regionTerm = String(req.query.region || "").trim();
  if (regionTerm) {
    const region = await resolveTaxonomy(Region, regionTerm);
    if (!region) {
      return ok(res, { items: [], total: 0, page, pages: 0 }, "Nəticə tapılmadı.");
    }
    filter.region = region._id;
  }

  const categoryTerm = String(req.query.category || "").trim();
  if (categoryTerm) {
    const category = await resolveTaxonomy(Category, categoryTerm);
    if (!category) {
      return ok(res, { items: [], total: 0, page, pages: 0 }, "Nəticə tapılmadı.");
    }
    filter.category = category._id;
  }

  const total = await Place.countDocuments(filter);
  const pages = Math.ceil(total / limit);
  let items;

  if (req.query.sort === "rating") {
    // Rank by the review average, then load the page with populated taxonomy.
    const ranked = await Place.aggregate([
      { $match: filter },
      { $lookup: { from: "reviews", localField: "_id", foreignField: "place", as: "placeReviews" } },
      {
        $addFields: {
          averageRating: {
            $ifNull: [{ $round: [{ $avg: "$placeReviews.rating" }, 1] }, 0],
          },
        },
      },
      { $sort: { averageRating: -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { _id: 1, averageRating: 1 } },
    ]);

    const docs = await Place.find({ _id: { $in: ranked.map((row) => row._id) } }).populate(
      POPULATE_TAXONOMY
    );
    const byId = new Map(docs.map((doc) => [String(doc._id), doc.toObject()]));

    items = ranked
      .map((row) => {
        const doc = byId.get(String(row._id));
        return doc ? { ...doc, averageRating: row.averageRating } : null;
      })
      .filter(Boolean);
  } else {
    const docs = await Place.find(filter)
      .sort(SORT_STAGES[sortKey])
      .skip(skip)
      .limit(limit)
      .populate(POPULATE_TAXONOMY);

    const ratings = await ratingMapFor(docs.map((doc) => doc._id));
    items = docs.map((doc) => ({
      ...doc.toObject(),
      averageRating: ratings.get(String(doc._id)) || 0,
    }));
  }

  return ok(res, { items, total, page, pages }, "Yerlərin siyahısı.");
});

const getBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").trim().toLowerCase();
  const place = await Place.findOne({ slug, isActive: true, deletedAt: null })
    .populate("createdBy", "name")
    .populate(POPULATE_TAXONOMY);

  if (!place) {
    return fail(res, 404, "Belə bir yer tapılmadı.");
  }

  const reviews = await Review.find({ place: place._id })
    .sort({ createdAt: -1 })
    .populate("user", "name");

  const averageRating = await place.getAverageRating();

  return ok(res, { place: { ...place.toObject(), averageRating }, reviews }, "Yer məlumatı.");
});

module.exports = { list, getBySlug, resolveTaxonomy };
