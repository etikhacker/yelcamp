const request = require("supertest");
const User = require("../server/models/User");
const Place = require("../server/models/Place");
const Category = require("../server/models/Category");
const Region = require("../server/models/Region");
const Tour = require("../server/models/Tour");
const Booking = require("../server/models/Booking");
const { connectTestDb, disconnectTestDb, getApp, csrfHeaders } = require("./helpers");

let app;
let agent;
let adminAgent;
let creator;
let tour;
let departureId;
let place;
let category;

jest.setTimeout(60000);

function futureDate(days = 5) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

beforeAll(async () => {
  await connectTestDb();
  app = getApp();

  // Accounts are created once: repeated registrations would hit the auth
  // rate limiter and leave the suite without a session.
  adminAgent = request.agent(app);
  await adminAgent.post("/api/auth/register").set(csrfHeaders()).send({
    name: "Admin",
    email: "admin@example.com",
    password: "Password123",
  });
  await User.updateOne({ email: "admin@example.com" }, { role: "admin" });
  await adminAgent.post("/api/auth/login").set(csrfHeaders()).send({
    email: "admin@example.com",
    password: "Password123",
  });
  creator = await User.findOne({ email: "admin@example.com" });

  agent = request.agent(app);
  await agent.post("/api/auth/register").set(csrfHeaders()).send({
    name: "Customer",
    email: "cust@example.com",
    password: "Password123",
  });
});

afterAll(async () => {
  await disconnectTestDb();
});

beforeEach(async () => {
  await Promise.all([
    Place.deleteMany({}),
    Booking.deleteMany({}),
    Category.deleteMany({}),
    Region.deleteMany({}),
    Tour.deleteMany({}),
  ]);

  category = await Category.create({ name: "Təbiət", slug: "tebiet" });
  const region = await Region.create({ name: "Göygöl", slug: "goygol" });
  place = await Place.create({
    title: "Göygöl Milli Parkı",
    slug: "goygol-milli-parki",
    region: region._id,
    category: category._id,
    description: "Göygöl milli parkı üçün test təsviri.",
    ticketPrice: 5,
    isActive: true,
    createdBy: creator._id,
  });

  tour = await Tour.create({
    title: "Göygöl turu",
    slug: "goygol-turu",
    description: "İki günlük Göygöl turu üçün kifayət qədər uzun təsvir.",
    category: category._id,
    places: [place._id],
    durationDays: 2,
    price: 100,
    capacity: 10,
    difficulty: "asan",
    includes: ["Nahar", "Bələdçi"],
    excludes: ["Sığorta"],
    itinerary: [{ day: 1, title: "Yola düşmə" }],
    departures: [{ date: futureDate(), seatsTotal: 5, seatsBooked: 0 }],
    isActive: true,
    createdBy: creator._id,
  });
  departureId = String(tour.departures[0]._id);
});

async function bookTour(seats, { agent: booker = agent, tourId = tour._id, departure = departureId } = {}) {
  return booker.post("/api/bookings").set(csrfHeaders()).send({
    tourId: String(tourId),
    departureId: String(departure),
    peopleCount: seats,
  });
}

async function seatsBooked(tourId = tour._id, departure = departureId) {
  const doc = await Tour.findById(tourId);
  return doc.departures.id(departure).seatsBooked;
}

describe("Tours", () => {
  test("public list returns active tours with category and next departure", async () => {
    const res = await request(app).get("/api/tours");
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items[0].category.slug).toBe("tebiet");
    expect(res.body.data.items[0].nextDeparture.seatsTotal).toBe(5);
  });

  test("public list filters by category, price and duration", async () => {
    const byCategory = await request(app).get("/api/tours?category=tebiet");
    expect(byCategory.body.data.total).toBe(1);

    const tooExpensive = await request(app).get("/api/tours?minPrice=500");
    expect(tooExpensive.body.data.total).toBe(0);

    const short = await request(app).get("/api/tours?minDays=3");
    expect(short.body.data.total).toBe(0);
  });

  test("public detail returns upcoming departures with free seats", async () => {
    const res = await request(app).get("/api/tours/goygol-turu");
    expect(res.status).toBe(200);
    expect(res.body.data.upcomingDepartures).toHaveLength(1);
    expect(res.body.data.upcomingDepartures[0].seatsAvailable).toBe(5);
    expect(res.body.data.tour.places[0].slug).toBe("goygol-milli-parki");
  });

  test("inactive tours are hidden", async () => {
    await Tour.updateOne({ _id: tour._id }, { isActive: false });
    const detail = await request(app).get("/api/tours/goygol-turu");
    expect(detail.status).toBe(404);
    const list = await request(app).get("/api/tours");
    expect(list.body.data.total).toBe(0);
  });

  test("booking a tour reserves seats and computes the price on the server", async () => {
    const res = await bookTour(2);
    expect(res.status).toBe(201);
    expect(res.body.data.booking.type).toBe("tour");
    expect(res.body.data.booking.totalPrice).toBe(200);
    expect(res.body.data.booking.tour.title).toBe("Göygöl turu");
    expect(await seatsBooked()).toBe(2);
  });

  test("rejects a tour booking beyond the free seats", async () => {
    const res = await bookTour(6);
    expect(res.status).toBe(409);
    expect(await seatsBooked()).toBe(0);
  });

  test("seat holding is atomic under concurrent requests", async () => {
    await Tour.updateOne({ _id: tour._id }, { "departures.0.seatsTotal": 3 });

    const results = await Promise.all([bookTour(2), bookTour(2)]);
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await seatsBooked()).toBe(2);
  });

  test("cancelling a tour booking returns the seats", async () => {
    const created = await bookTour(2);
    const bookingId = created.body.data.booking._id;

    const res = await agent.put(`/api/bookings/${bookingId}/cancel`).set(csrfHeaders()).send();
    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe("cancelled");
    expect(await seatsBooked()).toBe(0);
  });

  test("a declined payment releases seats and a retry takes them again", async () => {
    const created = await bookTour(2);
    const bookingId = created.body.data.booking._id;

    const declined = await agent.post(`/api/bookings/${bookingId}/pay`).set(csrfHeaders()).send({
      cardNumber: "4000 0000 0000 0002",
      expiry: "12/30",
      cvv: "123",
    });
    expect(declined.status).toBe(400);
    expect(await seatsBooked()).toBe(0);

    const booking = await Booking.findById(bookingId);
    expect(booking.status).toBe("failed");
    expect(booking.seatsReleased).toBe(true);

    const retry = await agent.post(`/api/bookings/${bookingId}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });
    expect(retry.status).toBe(200);
    expect(retry.body.data.booking.status).toBe("paid");
    expect(await seatsBooked()).toBe(2);
  });

  test("a successful payment keeps the seats", async () => {
    const created = await bookTour(2);
    const bookingId = created.body.data.booking._id;

    const res = await agent.post(`/api/bookings/${bookingId}/pay`).set(csrfHeaders()).send({
      cardNumber: "4242 4242 4242 4242",
      expiry: "12/30",
      cvv: "123",
    });
    expect(res.status).toBe(200);
    expect(await seatsBooked()).toBe(2);
  });

  test("admin can create a tour with multipart fields", async () => {
    const res = await adminAgent
      .post("/api/admin/tours")
      .set(csrfHeaders())
      .field("title", "Şəki turu")
      .field("description", "İki günlük Şəki turu üçün kifayət qədər uzun təsvir.")
      .field("category", String(category._id))
      .field("durationDays", "2")
      .field("price", "150")
      .field("capacity", "12")
      .field("difficulty", "orta")
      .field("places", JSON.stringify([String(place._id)]))
      .field("includes", JSON.stringify(["Bələdçi"]))
      .field("excludes", JSON.stringify(["Sığorta"]))
      .field("itinerary", JSON.stringify([{ day: 1, title: "Şəkiyə yola düşmə" }]))
      .field("departures", JSON.stringify([{ date: futureDate(10).toISOString().slice(0, 10), seatsTotal: 10 }]));

    expect(res.status).toBe(201);
    expect(res.body.data.tour.slug).toBe("seki-turu");
    expect(res.body.data.tour.departures).toHaveLength(1);
    expect(res.body.data.tour.itinerary[0].day).toBe(1);
  });

  test("admin tour list requires the admin role", async () => {
    const res = await agent.get("/api/admin/tours");
    expect(res.status).toBe(403);
  });
});
