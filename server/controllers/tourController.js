const mongoose = require("mongoose");
const Tour = require("../models/Tour");
const Category = require("../models/Category");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { resolveTaxonomy } = require("./placeController");

const SORT_STAGES = {
  newest: { createdAt: -1 },
  price: { price: 1, createdAt: -1 },
  priceDesc: { price: -1, createdAt: -1 },
  duration: { durationDays: 1, createdAt: -1 },
  featured: { isFeatured: -1, createdAt: -1 },
};

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function upcomingDepartures(departures) {
  const today = startOfToday();
  return (departures || [])
    .filter((departure) => departure && departure.date && new Date(departure.date) >= today)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map((departure) => ({
      _id: departure._id,
      date: departure.date,
      seatsTotal: departure.seatsTotal,
      seatsBooked: departure.seatsBooked,
      seatsAvailable: Math.max(0, Number(departure.seatsTotal) - Number(departure.seatsBooked)),
    }));
}

const list = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const skip = (page - 1) * limit;
  const sort = SORT_STAGES[req.query.sort] || SORT_STAGES.newest;

  const filter = { isActive: true };

  const q = String(req.query.q || "").trim();
  if (q) {
    const pattern = new RegExp(escapeRegExp(q), "i");
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const categoryTerm = String(req.query.category || "").trim();
  if (categoryTerm) {
    const category = await resolveTaxonomy(Category, categoryTerm);
    if (!category) {
      return ok(res, { items: [], total: 0, page, pages: 0 }, "Nəticə tapılmadı.");
    }
    filter.category = category._id;
  }

  const minPrice = Number(req.query.minPrice);
  const maxPrice = Number(req.query.maxPrice);
  if (req.query.minPrice !== undefined && req.query.minPrice !== "" && Number.isFinite(minPrice)) {
    filter.price = { ...(filter.price || {}), $gte: Math.max(0, minPrice) };
  }
  if (req.query.maxPrice !== undefined && req.query.maxPrice !== "" && Number.isFinite(maxPrice)) {
    filter.price = { ...(filter.price || {}), $lte: Math.max(0, maxPrice) };
  }

  const duration = Number(req.query.duration);
  if (req.query.duration !== undefined && req.query.duration !== "" && Number.isInteger(duration)) {
    filter.durationDays = duration;
  }
  const minDays = Number(req.query.minDays);
  const maxDays = Number(req.query.maxDays);
  if (req.query.minDays !== undefined && req.query.minDays !== "" && Number.isFinite(minDays)) {
    filter.durationDays = { ...(filter.durationDays || {}), $gte: minDays };
  }
  if (req.query.maxDays !== undefined && req.query.maxDays !== "" && Number.isFinite(maxDays)) {
    filter.durationDays = { ...(filter.durationDays || {}), $lte: maxDays };
  }

  const today = startOfToday();
  const [total, items] = await Promise.all([
    Tour.countDocuments(filter),
    Tour.aggregate([
      { $match: filter },
      { $lookup: { from: "categories", localField: "category", foreignField: "_id", as: "categoryDoc" } },
      { $unwind: { path: "$categoryDoc", preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          category: {
            $cond: [
              { $ifNull: ["$categoryDoc._id", false] },
              {
                _id: "$categoryDoc._id",
                name: "$categoryDoc.name",
                slug: "$categoryDoc.slug",
                icon: "$categoryDoc.icon",
              },
              null,
            ],
          },
          upcomingDepartures: {
            $filter: {
              input: { $ifNull: ["$departures", []] },
              as: "departure",
              cond: {
                $and: [
                  { $gte: ["$$departure.date", today] },
                  {
                    $gt: [
                      { $subtract: ["$$departure.seatsTotal", "$$departure.seatsBooked"] },
                      0,
                    ],
                  },
                ],
              },
            },
          },
        },
      },
      {
        $addFields: {
          nextDeparture: { $arrayElemAt: ["$upcomingDepartures", 0] },
          seatsAvailable: {
            $sum: {
              $map: {
                input: "$upcomingDepartures",
                as: "departure",
                in: { $subtract: ["$$departure.seatsTotal", "$$departure.seatsBooked"] },
              },
            },
          },
        },
      },
      { $project: { categoryDoc: 0, upcomingDepartures: 0 } },
      { $sort: sort },
      { $skip: skip },
      { $limit: limit },
    ]),
  ]);

  return ok(
    res,
    { items, total, page, pages: Math.ceil(total / limit) || 0 },
    "Tur paketlərinin siyahısı."
  );
});

const getBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").trim().toLowerCase();
  if (!slug) {
    return fail(res, 400, "Tur identifikatoru tələb olunur.");
  }

  const tour = await Tour.findOne({ slug, isActive: true })
    .populate("category", "name slug icon")
    .populate("places", "title slug images region category")
    .populate("createdBy", "name");

  if (!tour) {
    return fail(res, 404, "Belə bir tur paketi tapılmadı.");
  }

  const departures = upcomingDepartures(tour.departures);

  return ok(
    res,
    { tour: { ...tour.toObject(), upcomingDepartures: departures }, upcomingDepartures: departures },
    "Tur paketi məlumatı."
  );
});

module.exports = { list, getBySlug, upcomingDepartures, SORT_STAGES, escapeRegExp };
