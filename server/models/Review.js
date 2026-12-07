const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    place: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Place",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Reytinq tam ədəd olmalıdır.",
      },
    },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// One review per user per place.
reviewSchema.index({ place: 1, user: 1 }, { unique: true });
reviewSchema.index({ place: 1, createdAt: -1 });

module.exports = mongoose.model("Review", reviewSchema);
