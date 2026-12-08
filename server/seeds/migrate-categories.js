require("dotenv").config();
const mongoose = require("mongoose");

const { connectDatabase } = require("../config/db");
const Category = require("../models/Category");
const Region = require("../models/Region");
const { slugify } = require("../utils/slugify");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yellcamp";

const DEFAULT_CATEGORIES = [
  { name: "Təbiət", icon: "🌿" },
  { name: "Tarix", icon: "🏛️" },
  { name: "Dini", icon: "🕌" },
  { name: "Şəhər", icon: "🏙️" },
  { name: "İstirahət", icon: "🏖️" },
];

const DEFAULT_REGIONS = [
  "Bakı",
  "Şəki",
  "Qobustan",
  "Quba",
  "Göygöl",
  "İsmayıllı",
  "Şuşa",
  "Qəbələ",
  "Naftalan",
  "Qusar",
  "Cəbrayıl",
  "Naxçıvan",
  "Qax",
  "Şamaxı",
];

async function ensureDoc(Model, name, index, extra = {}) {
  const baseSlug = slugify(name) || `item-${index}`;
  let slug = baseSlug;
  let suffix = 1;

  // Keep slugs unique without overwriting an existing document.
  while (await Model.exists({ slug, name: { $ne: name } })) {
    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }

  const existing = await Model.findOne({ name });
  if (existing) {
    return existing;
  }

  return Model.create({ name, slug, order: index, isActive: true, ...extra });
}

function buildLookup(docs) {
  const map = new Map();
  for (const doc of docs) {
    map.set(String(doc.name).toLowerCase(), doc);
    map.set(String(doc.slug).toLowerCase(), doc);
    map.set(slugify(doc.name), doc);
  }
  return map;
}

async function migrate() {
  await connectDatabase(MONGO_URI);

  const categoryDocs = [];
  for (let index = 0; index < DEFAULT_CATEGORIES.length; index += 1) {
    const item = DEFAULT_CATEGORIES[index];
    categoryDocs.push(await ensureDoc(Category, item.name, index, { icon: item.icon }));
  }

  const regionDocs = [];
  for (let index = 0; index < DEFAULT_REGIONS.length; index += 1) {
    regionDocs.push(await ensureDoc(Region, DEFAULT_REGIONS[index], index));
  }

  const places = mongoose.connection.collection("places");
  const allPlaces = await places.find({}).toArray();

  // Any legacy region name not in the default list is created on the fly.
  const regionByKey = buildLookup(regionDocs);
  for (const place of allPlaces) {
    const legacy = place.region;
    if (typeof legacy !== "string" || !legacy.trim()) {
      continue;
    }
    const key = legacy.trim();
    const found = regionByKey.get(key.toLowerCase()) || regionByKey.get(slugify(key));
    if (!found) {
      const created = await ensureDoc(Region, key, regionDocs.length);
      regionDocs.push(created);
      regionByKey.set(key.toLowerCase(), created);
      regionByKey.set(String(created.slug).toLowerCase(), created);
      regionByKey.set(slugify(created.name), created);
      console.log(`Yeni region yaradıldı: ${key}`);
    }
  }

  const categoryByKey = buildLookup(categoryDocs);

  let updated = 0;
  let skipped = 0;

  for (const place of allPlaces) {
    const set = {};
    const legacyCategory = place.category;
    const legacyRegion = place.region;

    if (typeof legacyCategory === "string" && legacyCategory.trim()) {
      const key = legacyCategory.trim();
      const found =
        categoryByKey.get(key.toLowerCase()) || categoryByKey.get(slugify(key));
      if (!found) {
        throw new Error(
          `"${place.title}" üçün "${key}" kateqoriyası tapılmadı. Əvvəlcə onu yaradın.`
        );
      }
      set.category = found._id;
    }

    if (typeof legacyRegion === "string" && legacyRegion.trim()) {
      const key = legacyRegion.trim();
      const found =
        regionByKey.get(key.toLowerCase()) || regionByKey.get(slugify(key));
      if (!found) {
        throw new Error(
          `"${place.title}" üçün "${key}" regionu tapılmadı. Əvvəlcə onu yaradın.`
        );
      }
      set.region = found._id;
    }

    if (Object.keys(set).length === 0) {
      skipped += 1;
      continue;
    }

    await places.updateOne({ _id: place._id }, { $set: set });
    updated += 1;
  }

  console.log(`Kateqoriyalar: ${categoryDocs.length}, regionlar: ${regionDocs.length}`);
  console.log(`Yenilənən yer: ${updated}, artıq uyğun: ${skipped}`);

  await mongoose.disconnect();
  console.log("Migrasiya tamamlandı.");
}

migrate().catch(async (error) => {
  console.error("Migrasiya uğursuz oldu:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
