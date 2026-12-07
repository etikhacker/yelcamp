const bcrypt = require("bcrypt");
const User = require("../models/User");
const Review = require("../models/Review");
const Favorite = require("../models/Favorite");
const Booking = require("../models/Booking");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");

const SALT_ROUNDS = 12;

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

async function loadUser(req) {
  const user = await User.findById(req.session.userId);
  if (!user || user.isBlocked) {
    return null;
  }
  return user;
}

const getProfile = asyncHandler(async (req, res) => {
  const user = await loadUser(req);
  if (!user) {
    return fail(res, 404, "Hesab tapılmadı.");
  }

  return ok(res, { user: user.toSafeJSON() }, "Profil məlumatları.");
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await loadUser(req);
  if (!user) {
    return fail(res, 404, "Hesab tapılmadı.");
  }

  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();

  const emailTaken = await User.findOne({ email, _id: { $ne: user._id } });
  if (emailTaken) {
    return fail(res, 409, "Bu e-poçt ilə başqa hesab mövcuddur.");
  }

  user.name = name;
  user.email = email;

  try {
    await user.save();
  } catch (error) {
    if (error && error.code === 11000) {
      return fail(res, 409, "Bu e-poçt ilə başqa hesab mövcuddur.");
    }
    throw error;
  }

  req.session.name = user.name;
  await saveSession(req);

  return ok(res, { user: user.toSafeJSON() }, "Profil yeniləndi.");
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.session.userId);
  if (!user) {
    return fail(res, 404, "Hesab tapılmadı.");
  }

  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    return fail(res, 400, "Köhnə parol yanlışdır.");
  }

  if (currentPassword === newPassword) {
    return fail(res, 400, "Yeni parol köhnə paroldan fərqli olmalıdır.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();

  // Rotate the session id so a stolen cookie stops working after the change.
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.name = user.name;
  await saveSession(req);

  return ok(res, null, "Parol dəyişdirildi.");
});

const removeAccount = asyncHandler(async (req, res) => {
  const userId = req.session.userId;

  const user = await User.findById(userId);
  if (!user) {
    return fail(res, 404, "Hesab tapılmadı.");
  }

  // Only ever touch rows that belong to the signed-in user.
  await Promise.all([
    Review.deleteMany({ user: userId }),
    Favorite.deleteMany({ user: userId }),
    Booking.deleteMany({ user: userId }),
  ]);
  await user.deleteOne();

  await destroySession(req, res);

  return ok(res, null, "Hesabınız silindi.");
});

module.exports = { getProfile, updateProfile, changePassword, removeAccount };
