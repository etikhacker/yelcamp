const mongoose = require("mongoose");

function createTaxonomyModel(modelName) {
  const schema = new mongoose.Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 80, unique: true },
      slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        maxlength: 100,
      },
      icon: { type: String, trim: true, maxlength: 40, default: "📍" },
      order: { type: Number, default: 0, min: 0 },
      isActive: { type: Boolean, default: true },
    },
    { timestamps: { createdAt: true, updatedAt: true } }
  );

  schema.index({ order: 1, name: 1 });

  return mongoose.model(modelName, schema);
}

module.exports = { createTaxonomyModel };
