const crypto = require("crypto");
const request = require("supertest");
const User = require("../server/models/User");
const { connectTestDb, disconnectTestDb, getApp, csrfHeaders } = require("./helpers");

const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");
const VALID_TOKEN = "a".repeat(64);

let app;

beforeAll(async () => {
  await connectTestDb();
  app = getApp();
});

afterAll(async () => {
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
  await disconnectTestDb();
});

beforeEach(async () => {
  await User.deleteMany({});
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
});

async function makeUser(overrides = {}) {
  return User.create({
    name: "Reset User",
    email: "reset@example.com",
    passwordHash: "x",
    ...overrides,
  });
}

describe("Password reset", () => {
  test("forgot-password returns the same message for known and unknown e-mails", async () => {
    await makeUser();

    const unknown = await request(app)
      .post("/api/auth/forgot-password")
      .set(csrfHeaders())
      .send({ email: "nobody@example.com" });
    const known = await request(app)
      .post("/api/auth/forgot-password")
      .set(csrfHeaders())
      .send({ email: "reset@example.com" });

    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(unknown.body.success).toBe(true);
    expect(unknown.body.message).toBe(known.body.message);
    expect(unknown.body.data).toBeNull();
  });

  test("only the token hash is stored, with a 30 minute expiry", async () => {
    const user = await makeUser();
    await request(app)
      .post("/api/auth/forgot-password")
      .set(csrfHeaders())
      .send({ email: user.email });

    const fresh = await User.findById(user._id).select(
      "+passwordResetTokenHash +passwordResetExpires"
    );

    expect(fresh.passwordResetTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(fresh.passwordResetTokenHash).not.toBe(VALID_TOKEN);
    const minutes = (fresh.passwordResetExpires.getTime() - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(28);
    expect(minutes).toBeLessThanOrEqual(30);
  });

  test("reset works once, changes the password and deletes the token", async () => {
    const user = await makeUser();
    user.passwordResetTokenHash = hash(VALID_TOKEN);
    user.passwordResetExpires = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    const reset = await request(app)
      .post(`/api/auth/reset-password/${VALID_TOKEN}`)
      .set(csrfHeaders())
      .send({ password: "NewPassword123" });
    expect(reset.status).toBe(200);

    const login = await request(app)
      .post("/api/auth/login")
      .set(csrfHeaders())
      .send({ email: user.email, password: "NewPassword123" });
    expect(login.status).toBe(200);

    const stored = await User.findById(user._id).select("+passwordResetTokenHash");
    expect(stored.passwordResetTokenHash).toBeUndefined();

    const reuse = await request(app)
      .post(`/api/auth/reset-password/${VALID_TOKEN}`)
      .set(csrfHeaders())
      .send({ password: "AnotherPassword123" });
    expect(reuse.status).toBe(400);
  });

  test("expired or malformed tokens are rejected", async () => {
    const user = await makeUser();
    user.passwordResetTokenHash = hash(VALID_TOKEN);
    user.passwordResetExpires = new Date(Date.now() - 1000);
    await user.save();

    const expired = await request(app)
      .post(`/api/auth/reset-password/${VALID_TOKEN}`)
      .set(csrfHeaders())
      .send({ password: "NewPassword123" });
    expect(expired.status).toBe(400);

    const malformed = await request(app)
      .post("/api/auth/reset-password/not-a-token")
      .set(csrfHeaders())
      .send({ password: "NewPassword123" });
    expect(malformed.status).toBe(400);
  });

  test("short password is rejected by validation", async () => {
    const res = await request(app)
      .post(`/api/auth/reset-password/${VALID_TOKEN}`)
      .set(csrfHeaders())
      .send({ password: "short" });
    expect(res.status).toBe(400);
  });
});

describe("E-mail verification", () => {
  test("verification link marks the account verified and works once", async () => {
    const user = await makeUser({ isEmailVerified: false });
    user.emailVerificationTokenHash = hash(VALID_TOKEN);
    user.emailVerificationExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const first = await request(app)
      .post(`/api/auth/verify-email/${VALID_TOKEN}`)
      .set(csrfHeaders());
    expect(first.status).toBe(200);

    const stored = await User.findById(user._id);
    expect(stored.isEmailVerified).toBe(true);

    const second = await request(app)
      .post(`/api/auth/verify-email/${VALID_TOKEN}`)
      .set(csrfHeaders());
    expect(second.status).toBe(400);
  });

  test("unverified users cannot book when verification is required", async () => {
    process.env.REQUIRE_EMAIL_VERIFICATION = "true";
    const agent = request.agent(app);

    const registered = await agent.post("/api/auth/register").set(csrfHeaders()).send({
      name: "Unverified",
      email: "unverified@example.com",
      password: "Password123",
    });
    expect(registered.status).toBe(201);
    expect(registered.body.data.user.isEmailVerified).toBe(false);

    const booking = await agent.post("/api/bookings").set(csrfHeaders()).send({});
    expect(booking.status).toBe(403);
    expect(booking.body.message).toContain("təsdiqləyin");
  });
});

describe("Forgot-password rate limit", () => {
  test("repeated requests are throttled", async () => {
    let throttled = false;
    for (let i = 0; i < 8; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .set(csrfHeaders())
        .send({ email: `limit${i}@example.com` });
      if (res.status === 429) {
        throttled = true;
        break;
      }
    }
    expect(throttled).toBe(true);
  });
});
