const bcrypt = require("bcrypt");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { ok, fail } = require("../utils/response");
const { createToken, hashToken, isTokenFormat, appBaseUrl } = require("../utils/tokens");
const { sendMailSafe } = require("../utils/mailer");
const { passwordResetEmail, emailVerificationEmail } = require("../utils/emailTemplates");

const SALT_ROUNDS = 12;
const RESET_TTL_MINUTES = 30;
const VERIFICATION_TTL_HOURS = 24;

// Deliberately identical for known and unknown addresses so the endpoint
// cannot be used to discover which e-mails have accounts.
const FORGOT_MESSAGE =
  "Əgər bu e-poçt ünvanı ilə hesab varsa, şifrə bərpası linki göndərildi. Zəhmət olmasa gələnlər (və spam) qovluğunu yoxlayın.";
const INVALID_LINK_MESSAGE = "Link etibarsızdır və ya vaxtı bitib. Yeni link tələb edin.";

const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await User.findOne({ email });

  if (user) {
    const token = createToken();
    user.passwordResetTokenHash = hashToken(token);
    user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);
    await user.save();

    const link = `${appBaseUrl(req)}/pages/reset-password.html?token=${token}`;
    await sendMailSafe({
      to: user.email,
      ...passwordResetEmail({ name: user.name, link, expiresInMinutes: RESET_TTL_MINUTES }),
    });
  }

  return ok(res, null, FORGOT_MESSAGE);
});

const resetPassword = asyncHandler(async (req, res) => {
  const token = String(req.params.token || "").trim();
  if (!isTokenFormat(token)) {
    return fail(res, 400, INVALID_LINK_MESSAGE);
  }

  const password = String(req.body.password || "");
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  });

  if (!user) {
    return fail(res, 400, INVALID_LINK_MESSAGE);
  }

  user.passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  // Clearing the hash makes the link single-use; a later reset attempt fails.
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  return ok(res, null, "Şifrəniz yeniləndi. İndi yeni şifrə ilə daxil ola bilərsiniz.");
});

const verifyEmail = asyncHandler(async (req, res) => {
  const token = String(req.params.token || "").trim();
  if (!isTokenFormat(token)) {
    return fail(res, 400, "Təsdiq linki etibarsızdır və ya vaxtı bitib.");
  }

  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpires: { $gt: new Date() },
  });

  if (!user) {
    return fail(res, 400, "Təsdiq linki etibarsızdır və ya vaxtı bitib.");
  }

  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  return ok(res, { email: user.email }, "E-poçt ünvanınız təsdiqləndi.");
});

const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.session.userId);
  if (!user) {
    return fail(res, 401, "Bu əməliyyat üçün daxil olmalısınız.");
  }

  if (user.isEmailVerified) {
    return ok(res, null, "E-poçt ünvanınız artıq təsdiqlənib.");
  }

  const token = createToken();
  user.emailVerificationTokenHash = hashToken(token);
  user.emailVerificationExpires = new Date(
    Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000
  );
  await user.save();

  const link = `${appBaseUrl(req)}/pages/verify-email.html?token=${token}`;
  await sendMailSafe({
    to: user.email,
    ...emailVerificationEmail({ name: user.name, link, expiresInHours: VERIFICATION_TTL_HOURS }),
  });

  return ok(res, null, "Təsdiq linki yenidən göndərildi.");
});

// Shared with the register flow.
async function sendVerificationEmail(req, user) {
  const token = createToken();
  user.emailVerificationTokenHash = hashToken(token);
  user.emailVerificationExpires = new Date(
    Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000
  );
  await user.save();

  const link = `${appBaseUrl(req)}/pages/verify-email.html?token=${token}`;
  await sendMailSafe({
    to: user.email,
    ...emailVerificationEmail({ name: user.name, link, expiresInHours: VERIFICATION_TTL_HOURS }),
  });
}

module.exports = {
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  sendVerificationEmail,
  FORGOT_MESSAGE,
  RESET_TTL_MINUTES,
  VERIFICATION_TTL_HOURS,
};
