const request = require("supertest");
const User = require("../server/models/User");
const { connectTestDb, disconnectTestDb, getApp, csrfHeaders, ORIGIN } = require("./helpers");

let app;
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
});

describe("Auth", () => {
  test("register creates user and session", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .set(csrfHeaders())
      .send({ name: "Test User", email: "test@example.com", password: "Password123" });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe("test@example.com");
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  test("register rejects duplicate email", async () => {
    await request(app).post("/api/auth/register").set(csrfHeaders()).send({ name: "Test User", email: "dup@example.com", password: "Password123" });
    const res = await request(app).post("/api/auth/register").set(csrfHeaders()).send({ name: "Test User", email: "dup@example.com", password: "Password123" });
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test("login succeeds with valid credentials", async () => {
    await request(app).post("/api/auth/register").set(csrfHeaders()).send({ name: "Test User", email: "login@example.com", password: "Password123" });
    const res = await request(app).post("/api/auth/login").set(csrfHeaders()).send({ email: "login@example.com", password: "Password123" });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("login@example.com");
  });

  test("login rejects wrong password", async () => {
    await request(app).post("/api/auth/register").set(csrfHeaders()).send({ name: "Test User", email: "x@example.com", password: "Password123" });
    const res = await request(app).post("/api/auth/login").set(csrfHeaders()).send({ email: "x@example.com", password: "wrong" });
    expect(res.status).toBe(401);
  });

  test("logout clears session", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").set(csrfHeaders()).send({ name: "Test User", email: "y@example.com", password: "Password123" });
    const logout = await agent.post("/api/auth/logout").set(csrfHeaders()).send();
    expect(logout.status).toBe(200);
    const me = await agent.get("/api/auth/me");
    expect(me.body.data.user).toBeNull();
  });

  test("CSRF: mutating request without custom header is rejected", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "a@b.com", password: "x" });
    expect(res.status).toBe(403);
  });

  test("CSRF: request with foreign origin is rejected", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("X-Requested-With", "XMLHttpRequest")
      .set("Origin", "https://evil.example")
      .send({ email: "a@b.com", password: "x" });
    expect(res.status).toBe(403);
  });
});
