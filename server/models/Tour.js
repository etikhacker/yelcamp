const mongoose = require("mongoose");
const { slugify } = require("../utils/slugify");

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    filename: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const itinerarySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
  },
  { _id: false }
);

const departureSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  seatsTotal: { type: Number, required: true, min: 1 },
  seatsBooked: { type: Number, default: 0, min: 0 },
});

const tourSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
    },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    places: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Place" }], default: [] },
    durationDays: { type: Number, required: true, min: 1, max: 60 },
    price: { type: Number, required: true, min: 0, default: 0 },
    capacity: { type: Number, required: true, min: 1, max: 100, default: 20 },
    difficulty: {
      type: String,
      enum: ["asan", "orta", "cetin"],
      default: "orta",
    },
    includes: { type: [String], default: [] },
    excludes: { type: [String], default: [] },
    itinerary: { type: [itinerarySchema], default: [] },
    departures: { type: [departureSchema], default: [] },
    images: { type: [imageSchema], default: [] },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

tourSchema.index({ category: 1, isActive: 1 });
tourSchema.index({ price: 1 });
tourSchema.index({ durationDays: 1 });
tourSchema.index({ isFeatured: -1, createdAt: -1 });
tourSchema.index({ places: 1 });

tourSchema.pre("validate", async function fillSlug() {
  if (this.slug || !this.title) {
    return;
  }

  const base = slugify(this.title) || this._id.toString();
  let slug = base;
  let suffix = 1;

  while (await this.constructor.exists({ slug })) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }

  this.slug = slug;
});

module.exports = mongoose.model("Tour", tourSchema);
