const bcrypt = require("bcrypt");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { sendVerificationEmail } = require("./passwordController");

const SALT_ROUNDS = 12;

function emailVerificationRequired() {
  return process.env.REQUIRE_EMAIL_VERIFICATION === "true";
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

function destroySession(req, res) {
  return new Promise((resolve) => {
    req.session.destroy(() => {
      res.clearCookie("yellcamp.sid");
      resolve();
    });
  });
}

function applySession(req, user) {
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.name = user.name;
}

const register = asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const existing = await User.findOne({ email });
  if (existing) {
    return fail(res, 409, "Bu e-poçt ilə hesab artıq mövcuddur.");
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const needsVerification = emailVerificationRequired();
  const user = await User.create({ name, email, passwordHash, isEmailVerified: !needsVerification });

  if (needsVerification) {
    await sendVerificationEmail(req, user);
  }

  await regenerateSession(req);
  applySession(req, user);
  await saveSession(req);

  return ok(res, { user: user.toSafeJSON() }, "Qeydiyyat uğurla tamamlandı.", 201);
});

const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = await User.findOne({ email });
  const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

  if (!user || !passwordMatches) {
    return fail(res, 401, "E-poçt və ya şifrə yanlışdır.");
  }
  if (user.isBlocked) {
    return fail(res, 403, "Hesabınız bloklanıb. Dəstək xidməti ilə əlaqə saxlayın.");
  }

  await regenerateSession(req);
  applySession(req, user);
  await saveSession(req);

  return ok(res, { user: user.toSafeJSON() }, "Xoş gəldiniz!");
});

const logout = asyncHandler(async (req, res) => {
  await destroySession(req, res);
  return ok(res, null, "Çıxış edildi.");
});

const me = asyncHandler(async (req, res) => {
  if (!req.session.userId) {
    return ok(res, { user: null }, "Giriş edilməyib.");
  }

  const user = await User.findById(req.session.userId);
  if (!user || user.isBlocked) {
    await destroySession(req, res);
    return ok(res, { user: null }, "Giriş edilməyib.");
  }

  return ok(res, { user: user.toSafeJSON() }, "Aktiv sessiya.");
});

module.exports = { register, login, logout, me };
