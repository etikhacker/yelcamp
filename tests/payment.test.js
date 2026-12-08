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
jest.setTimeout(60000);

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

async function createBooking() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const res = await agent.post("/api/bookings").set(csrfHeaders()).send({
    placeId: place._id.toString(),
    visitDate: tomorrow.toISOString().slice(0, 10),
    peopleCount: 1,
  });
  return res.body.data.booking._id;
}

describe("Payment", () => {
  jest.setTimeout(20000);

  test("successful payment with 4242 card", async () => {
    const id = await createBooking();
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe("paid");
    expect(res.body.data.booking.payment.transactionId).toMatch(/^SIM-[0-9A-F]{8}$/);
  });

  test("declined card returns 400 and status failed", async () => {
    const id = await createBooking();
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4000 0000 0000 0002",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(400);
    const booking = await Booking.findById(id);
    expect(booking.status).toBe("failed");
  });

  test("invalid card number format", async () => {
    const id = await createBooking();
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "1234",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(400);
  });

  test("expired card", async () => {
    const id = await createBooking();
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "01/20",
      cvv: "123",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/bitib/i);
  });

  test("already paid booking cannot be paid again", async () => {
    const id = await createBooking();
    await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(400);
  });

  test("invalid Luhn card", async () => {
    const id = await createBooking();
    const res = await agent.post(`/api/bookings/${id}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4241",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(400);
  });
});
