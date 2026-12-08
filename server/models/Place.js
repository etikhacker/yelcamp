const mongoose = require("mongoose");

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    filename: { type: String, trim: true, default: "" },
    alt: { type: String, trim: true, maxlength: 200, default: "" },
    isPrimary: { type: Boolean, default: false },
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

const PLACE_STATUSES = ["draft", "published", "archived"];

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
    // Previous slugs, used for 301 redirects after a slug change.
    oldSlugs: { type: [String], default: [] },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    region: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Region",
      required: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    images: { type: [imageSchema], default: [] },
    location: { type: locationSchema, default: () => ({}) },
    address: { type: String, trim: true, maxlength: 300, default: "" },
    ticketPrice: { type: Number, required: true, min: 0, default: 0 },
    status: { type: String, enum: PLACE_STATUSES, default: "published" },
    isFeatured: { type: Boolean, default: false },
    // Derived from status so existing visibility checks keep working.
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

placeSchema.index({ category: 1, isActive: 1 });
placeSchema.index({ region: 1 });
placeSchema.index({ createdBy: 1 });
placeSchema.index({ status: 1 });
placeSchema.index({ deletedAt: 1 });
placeSchema.index({ oldSlugs: 1 });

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

placeSchema.pre("save", function normalizePlace() {
  // Status is the source of truth; isActive keeps legacy checks valid and
  // soft-deleted places are never active. Partial documents (loaded with a
  // limited `select`) do not have `status`, so they keep their isActive.
  if (this.status) {
    this.isActive = this.status === "published" && !this.deletedAt;
  }

  const images = this.images || [];
  let primarySeen = false;
  images.forEach((image) => {
    if (image.isPrimary && !primarySeen) {
      primarySeen = true;
    } else {
      image.isPrimary = false;
    }
  });
  if (!primarySeen && images.length) {
    images[0].isPrimary = true;
  }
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

module.exports = mongoose.model("Place", placeSchema);
module.exports.PLACE_STATUSES = PLACE_STATUSES;
