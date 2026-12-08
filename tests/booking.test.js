const request = require("supertest");
const User = require("../server/models/User");
const Place = require("../server/models/Place");
const Category = require("../server/models/Category");
const Region = require("../server/models/Region");
const Booking = require("../server/models/Booking");
const { connectTestDb, disconnectTestDb, getApp, csrfHeaders } = require("./helpers");

let app;
let agent;
let place;
jest.setTimeout(30000);

beforeAll(async () => {
  await connectTestDb();
  app = getApp();
});

afterAll(async () => {
  await disconnectTestDb();
});

beforeEach(async () => {
  await User.deleteMany({});
  await Place.deleteMany({});
  await Booking.deleteMany({});
  await Category.deleteMany({});
  await Region.deleteMany({});

  const creator = await User.create({ name: "Creator", email: "creator@example.com", passwordHash: "x", role: "admin" });
  const category = await Category.create({ name: "Şəhər", slug: "seher" });
  const region = await Region.create({ name: "Bakı", slug: "baki" });
  place = await Place.create({
    title: "Test Yer",
    slug: "test-yer",
    region: region._id,
    category: category._id,
    description: "Test təsvir mətni kifayət qədər uzun.",
    ticketPrice: 10,
    isActive: true,
    createdBy: creator._id,
  });

  agent = request.agent(app);
  await agent.post("/api/auth/register").set(csrfHeaders()).send({
    name: "Customer",
    email: "cust@example.com",
    password: "Password123",
  });
});

describe("Booking", () => {
  test("create booking with valid data", async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const res = await agent.post("/api/bookings").set(csrfHeaders()).send({
      placeId: place._id.toString(),
      visitDate: tomorrow.toISOString().slice(0, 10),
      peopleCount: 2,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.booking.totalPrice).toBe(20);
    expect(res.body.data.booking.status).toBe("pending");
  });

  test("rejects past visit date", async () => {
    const res = await agent.post("/api/bookings").set(csrfHeaders()).send({
      placeId: place._id.toString(),
      visitDate: "2020-01-01",
      peopleCount: 1,
    });
    expect(res.status).toBe(400);
  });

  test("rejects invalid people count", async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const res = await agent.post("/api/bookings").set(csrfHeaders()).send({
      placeId: place._id.toString(),
      visitDate: tomorrow.toISOString().slice(0, 10),
      peopleCount: 0,
    });
    expect(res.status).toBe(400);
  });

  test("getById enforces ownership", async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const createRes = await agent.post("/api/bookings").set(csrfHeaders()).send({
      placeId: place._id.toString(),
      visitDate: tomorrow.toISOString().slice(0, 10),
      peopleCount: 1,
    });
    const bookingId = createRes.body.data.booking._id;

    // Another user
    const agent2 = request.agent(app);
    await agent2.post("/api/auth/register").set(csrfHeaders()).send({
      name: "Other",
      email: "other@example.com",
      password: "Password123",
    });
    const res = await agent2.get(`/api/bookings/${bookingId}`);
    expect(res.status).toBe(404);
  });

  test("cancel pending booking", async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const createRes = await agent.post("/api/bookings").set(csrfHeaders()).send({
      placeId: place._id.toString(),
      visitDate: tomorrow.toISOString().slice(0, 10),
      peopleCount: 1,
    });
    const bookingId = createRes.body.data.booking._id;
    const res = await agent.put(`/api/bookings/${bookingId}/cancel`).set(csrfHeaders()).send();
    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe("cancelled");
  });
});
