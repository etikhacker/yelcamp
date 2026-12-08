const request = require("supertest");
const fs = require("fs");
const path = require("path");
const User = require("../server/models/User");
const Place = require("../server/models/Place");
const Category = require("../server/models/Category");
const Region = require("../server/models/Region");
const { connectTestDb, disconnectTestDb, getApp, csrfHeaders } = require("./helpers");

let app;
let adminAgent;
let adminUser;
let category;
let region;
let place;

const UPLOAD_DIR = path.join(__dirname, "..", "public", "uploads", "places");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489", "hex");

jest.setTimeout(60000);

function adminRequest(method, url) {
  return adminAgent[method](url).set(csrfHeaders());
}

beforeAll(async () => {
  await connectTestDb();
  app = getApp();

  // One registration only: repeated auth calls would hit the rate limiter.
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
  adminUser = await User.findOne({ email: "admin@example.com" });

  category = await Category.create({ name: "Tarix", slug: "tarix" });
  region = await Region.create({ name: "Bakı", slug: "baki" });
});

afterAll(async () => {
  await disconnectTestDb();
});

beforeEach(async () => {
  await Place.deleteMany({});
  place = await Place.create({
    title: "Qız Qalası",
    slug: "qiz-qalasi",
    region: region._id,
    category: category._id,
    description: "Test üçün kifayət qədər uzun təsvir mətni.",
    ticketPrice: 10,
    status: "published",
    createdBy: adminUser._id,
    images: [{ url: "/uploads/places/seed-1.jpg", filename: "seed-1.jpg", isPrimary: true }],
  });
});

describe("Admin place editing", () => {
  test("PUT updates fields, tracks the editor and keeps the old slug", async () => {
    const res = await adminRequest("put", `/api/admin/places/${place._id}`)
      .field("title", "Qız Qalası yenilənmiş")
      .field("slug", "qiz-qalasi-yeni")
      .field("description", "Yenilənmiş təsvir üçün kifayət qədər uzun mətn.")
      .field("category", String(category._id))
      .field("region", String(region._id))
      .field("ticketPrice", "18")
      .field("address", "İçərişəhər, Bakı")
      .field("lat", "40.3663")
      .field("lng", "49.8372")
      .field("status", "published");

    expect(res.status).toBe(200);
    const updated = res.body.data.place;
    expect(updated.slug).toBe("qiz-qalasi-yeni");
    expect(updated.oldSlugs).toContain("qiz-qalasi");
    expect(updated.updatedBy._id).toBe(String(adminUser._id));
    expect(updated.updatedAt).toBeTruthy();
    expect(updated.location.lat).toBeCloseTo(40.3663);
    expect(updated.location.lng).toBeCloseTo(49.8372);
    expect(updated.ticketPrice).toBe(18);
  });

  test("old slug redirects with 301 to the current slug", async () => {
    await adminRequest("put", `/api/admin/places/${place._id}`).field("slug", "qiz-qalasi-yeni");

    const res = await request(app).get("/pages/place.html?slug=qiz-qalasi");
    expect(res.status).toBe(301);
    expect(res.headers.location).toContain("qiz-qalasi-yeni");
  });

  test("rejects a slug that is already taken", async () => {
    await Place.create({
      title: "İkinci yer",
      slug: "ikinci-yer",
      region: region._id,
      category: category._id,
      description: "İkinci yer üçün kifayət qədər uzun təsvir mətni.",
      createdBy: adminUser._id,
    });

    const res = await adminRequest("put", `/api/admin/places/${place._id}`).field("slug", "ikinci-yer");
    expect(res.status).toBe(409);
  });

  test("draft and archived places are hidden from the public API", async () => {
    const draft = await adminRequest("patch", `/api/admin/places/${place._id}/status`).send({
      status: "draft",
    });
    expect(draft.status).toBe(200);
    expect(draft.body.data.place.isActive).toBe(false);

    const detail = await request(app).get("/api/places/qiz-qalasi");
    expect(detail.status).toBe(404);
    const list = await request(app).get("/api/places");
    expect(list.body.data.total).toBe(0);

    await adminRequest("patch", `/api/admin/places/${place._id}/status`).send({
      status: "published",
      isFeatured: true,
    });
    const published = await request(app).get("/api/places/qiz-qalasi");
    expect(published.status).toBe(200);
    expect(published.body.data.place.isFeatured).toBe(true);

    await adminRequest("patch", `/api/admin/places/${place._id}/status`).send({
      status: "archived",
    });
    const archived = await request(app).get("/api/places/qiz-qalasi");
    expect(archived.status).toBe(404);
  });

  test("appends, reorders, marks primary and deletes images (file removed from disk)", async () => {
    const uploaded = await adminRequest("put", `/api/admin/places/${place._id}`).attach(
      "images",
      PNG,
      { filename: "test-image.png", contentType: "image/png" }
    );

    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data.place.images).toHaveLength(2);
    const filename = uploaded.body.data.place.images[1].filename;
    const diskPath = path.join(UPLOAD_DIR, filename);
    expect(fs.existsSync(diskPath)).toBe(true);

    const primary = await adminRequest(
      "put",
      `/api/admin/places/${place._id}/images/${encodeURIComponent(filename)}/primary`
    );
    expect(primary.status).toBe(200);
    expect(primary.body.data.images[0].filename).toBe(filename);
    expect(primary.body.data.images[0].isPrimary).toBe(true);

    const order = [primary.body.data.images[1].filename, filename];
    const reordered = await adminRequest("put", `/api/admin/places/${place._id}/images/order`).send({
      order,
    });
    expect(reordered.status).toBe(200);
    expect(reordered.body.data.images.map((image) => image.filename)).toEqual(order);

    const removed = await adminRequest(
      "delete",
      `/api/admin/places/${place._id}/images/${encodeURIComponent(filename)}`
    );
    expect(removed.status).toBe(200);
    expect(removed.body.data.images).toHaveLength(1);
    expect(fs.existsSync(diskPath)).toBe(false);
  });

  test("refuses more than 8 images", async () => {
    place.images = Array.from({ length: 8 }, (_, index) => ({
      url: `/uploads/places/img-${index}.jpg`,
      filename: `img-${index}.jpg`,
      isPrimary: index === 0,
    }));
    await place.save();

    const res = await adminRequest("put", `/api/admin/places/${place._id}`).attach("images", PNG, {
      filename: "extra.png",
      contentType: "image/png",
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/8/);
  });

  test("soft delete moves a place to trash and restore brings it back", async () => {
    const deleted = await adminRequest("delete", `/api/admin/places/${place._id}`);
    expect(deleted.status).toBe(200);

    const publicDetail = await request(app).get("/api/places/qiz-qalasi");
    expect(publicDetail.status).toBe(404);

    const list = await adminAgent.get("/api/admin/places");
    expect(list.body.data.total).toBe(0);

    const trash = await adminAgent.get("/api/admin/places?deleted=true");
    expect(trash.body.data.total).toBe(1);

    const restored = await adminRequest("patch", `/api/admin/places/${place._id}/restore`).send({});
    expect(restored.status).toBe(200);
    const publicAgain = await request(app).get("/api/places/qiz-qalasi");
    expect(publicAgain.status).toBe(200);
  });

  test("bulk actions change status, category and trash state", async () => {
    const second = await Place.create({
      title: "İkinci yer",
      slug: "ikinci-yer",
      region: region._id,
      category: category._id,
      description: "İkinci yer üçün kifayət qədər uzun təsvir mətni.",
      createdBy: adminUser._id,
    });

    const otherCategory = await Category.create({ name: "Təbiət", slug: "tebiet" });
    const ids = [String(place._id), String(second._id)];

    const archive = await adminRequest("post", "/api/admin/places/bulk").send({
      ids,
      action: "archive",
    });
    expect(archive.status).toBe(200);
    expect(archive.body.data.modified).toBe(2);
    const publicList = await request(app).get("/api/places");
    expect(publicList.body.data.total).toBe(0);

    const categoryChange = await adminRequest("post", "/api/admin/places/bulk").send({
      ids,
      action: "category",
      categoryId: String(otherCategory._id),
    });
    expect(categoryChange.status).toBe(200);
    const afterCategory = await Place.findById(place._id);
    expect(String(afterCategory.category)).toBe(String(otherCategory._id));

    await adminRequest("post", "/api/admin/places/bulk").send({ ids, action: "publish" });
    const published = await request(app).get("/api/places");
    expect(published.body.data.total).toBe(2);

    await adminRequest("post", "/api/admin/places/bulk").send({ ids, action: "delete" });
    const trash = await adminAgent.get("/api/admin/places?deleted=true");
    expect(trash.body.data.total).toBe(2);

    await adminRequest("post", "/api/admin/places/bulk").send({ ids, action: "restore" });
    const restored = await adminAgent.get("/api/admin/places");
    expect(restored.body.data.total).toBe(2);
  });
});
