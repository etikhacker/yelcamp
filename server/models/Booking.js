const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: { type: String, enum: ["place", "tour"], default: "place" },
    place: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Place",
      required: function placeRequired() {
        return this.type !== "tour";
      },
    },
    tour: { type: mongoose.Schema.Types.ObjectId, ref: "Tour" },
    departureId: { type: mongoose.Schema.Types.ObjectId },
    // Tracks whether the reserved tour seats were given back (cancel/failure).
    seatsReleased: { type: Boolean, default: false },
    visitDate: { type: Date, required: true },
    peopleCount: { type: Number, required: true, min: 1, max: 20 },
    totalPrice: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled"],
      default: "pending",
    },
    // Simulator only. No real card data is stored.
    payment: {
      method: { type: String, enum: ["simulator"], default: "simulator" },
      transactionId: { type: String, trim: true },
      paidAt: { type: Date },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ place: 1, visitDate: 1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ tour: 1, departureId: 1 });

module.exports = mongoose.model("Booking", bookingSchema);
