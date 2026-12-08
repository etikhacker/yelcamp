require("dotenv").config();
const mongoose = require("mongoose");

const { connectDatabase } = require("../config/db");
const Place = require("../models/Place");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yellcamp";

async function migrate() {
  await connectDatabase(MONGO_URI);

  const missingStatus = await Place.updateMany(
    { status: { $exists: false } },
    { $set: { status: "published", isActive: true } }
  );
  console.log(`Status əlavə edildi: ${missingStatus.modifiedCount}`);

  const missingFeatured = await Place.updateMany(
    { isFeatured: { $exists: false } },
    { $set: { isFeatured: false } }
  );
  console.log(`isFeatured əlavə edildi: ${missingFeatured.modifiedCount}`);

  const places = await Place.find({});
  let imageDocs = 0;
  for (const place of places) {
    const images = place.images || [];
    let changed = false;
    images.forEach((image, index) => {
      const shouldBePrimary = index === 0;
      if (image.isPrimary !== shouldBePrimary) {
        image.isPrimary = shouldBePrimary;
        changed = true;
      }
    });
    if (changed) {
      imageDocs += 1;
      await place.save();
    }
  }
  console.log(`Əsas şəkil işarələri yeniləndi: ${imageDocs}`);

  await mongoose.disconnect();
  console.log("Place status migration tamamlandı.");
}

migrate().catch(async (error) => {
  console.error("Migration failed:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
