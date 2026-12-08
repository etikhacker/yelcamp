const request = require("supertest");
const User = require("../server/models/User");
const Place = require("../server/models/Place");
const Category = require("../server/models/Category");
const Region = require("../server/models/Region");
const Review = require("../server/models/Review");
const { connectTestDb, disconnectTestDb, getApp } = require("./helpers");

let app;
let category;
let region;
let place;

jest.setTimeout(30000);

beforeAll(async () => {
  await connectTestDb();
  app = getApp();

  category = await Category.create({ name: "Tarix", slug: "tarix" });
  region = await Region.create({ name: "Bakı", slug: "baki" });
});

afterAll(async () => {
  await disconnectTestDb();
});

beforeEach(async () => {
  await Promise.all([Place.deleteMany({}), Review.deleteMany({}), User.deleteMany({})]);

  const creator = await User.create({
    name: "Creator",
    email: "creator@example.com",
    passwordHash: "x",
    role: "admin",
  });

  place = await Place.create({
    title: "Qız Qalası",
    slug: "qiz-qalasi",
    region: region._id,
    category: category._id,
    description: "Qız Qalası üçün kifayət qədər uzun test təsviri.",
    ticketPrice: 15,
    status: "published",
    createdBy: creator._id,
    images: [
      {
        url: "/images/places/qiz-qalasi-1.jpg",
        filename: "qiz-qalasi-1.jpg",
        alt: "Qız Qalası — əsas şəkil",
        isPrimary: true,
      },
    ],
  });
});

describe("Public places API", () => {
  test("list returns populated category and region objects", async () => {
    const res = await request(app).get("/api/places");
    expect(res.status).toBe(200);
    const item = res.body.data.items[0];
    expect(item.category).toMatchObject({ name: "Tarix", slug: "tarix" });
    expect(item.region).toMatchObject({ name: "Bakı", slug: "baki" });
    expect(item.images[0].alt).toBe("Qız Qalası — əsas şəkil");
  });

  test("detail returns populated category, region and image alt", async () => {
    const res = await request(app).get("/api/places/qiz-qalasi");
    expect(res.status).toBe(200);
    expect(res.body.data.place.category.name).toBe("Tarix");
    expect(res.body.data.place.region.name).toBe("Bakı");
    expect(res.body.data.place.images[0].alt).toBe("Qız Qalası — əsas şəkil");
  });

  test("rating sort keeps populated taxonomy", async () => {
    const customer = await User.create({
      name: "Customer",
      email: "cust@example.com",
      passwordHash: "x",
      role: "customer",
    });
    await Review.create({ place: place._id, user: customer._id, rating: 5, comment: "Əla yer." });

    const res = await request(app).get("/api/places?sort=rating");
    expect(res.status).toBe(200);
    expect(res.body.data.items[0].averageRating).toBe(5);
    expect(res.body.data.items[0].category.name).toBe("Tarix");
    expect(res.body.data.items[0].region.name).toBe("Bakı");
  });

  test("category filter still works with populated output", async () => {
    const res = await request(app).get("/api/places?category=tarix");
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items[0].category.name).toBe("Tarix");
  });
});
