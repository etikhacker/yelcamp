const mongoose = require("mongoose");

const CATEGORIES = ["təbiət", "tarix", "dini", "şəhər", "istirahət"];

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    filename: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 },
  },
  { _id: false }
);

function slugify(value) {
  const map = { ə: "e", ı: "i", ş: "s", ç: "c", ö: "o", ü: "u", ğ: "g", İ: "i" };
  return String(value)
    .toLowerCase()
    .replace(/[əışçöüğİ]/g, (char) => map[char] || char)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const placeSchema = new mongoose.Schema(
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
    region: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, enum: CATEGORIES },
    images: { type: [imageSchema], default: [] },
    location: { type: locationSchema, default: () => ({}) },
    address: { type: String, trim: true, maxlength: 300, default: "" },
    ticketPrice: { type: Number, required: true, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

placeSchema.index({ category: 1, isActive: 1 });
placeSchema.index({ region: 1 });
placeSchema.index({ createdBy: 1 });

placeSchema.pre("validate", async function fillSlug() {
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

// Average rating of this place computed from the Review collection.
placeSchema.methods.getAverageRating = async function getAverageRating() {
  const Review = this.constructor.db.model("Review");
  const [result] = await Review.aggregate([
    { $match: { place: this._id } },
    { $group: { _id: null, average: { $avg: "$rating" } } },
  ]);

  if (!result) {
    return 0;
  }

  return Math.round(result.average * 10) / 10;
};

placeSchema.statics.CATEGORIES = CATEGORIES;

module.exports = mongoose.model("Place", placeSchema);
