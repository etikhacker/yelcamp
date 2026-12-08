const { fail } = require("../utils/response");
const User = require("../models/User");

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return fail(res, 401, "Bu əməliyyat üçün daxil olmalısınız.");
  }
  return next();
}

function requireRole(role) {
  return function roleGuard(req, res, next) {
    if (!req.session.userId) {
      return fail(res, 401, "Bu əməliyyat üçün daxil olmalısınız.");
    }
    if (req.session.role !== role) {
      return fail(res, 403, "Bu səhifəyə giriş icazəniz yoxdur.");
    }
    return next();
  };
}

// Guards the admin HTML pages, which live outside /public.
function requireAdminPage(req, res, next) {
  if (!req.session.userId) {
    return res.redirect("/pages/login.html");
  }
  if (req.session.role !== "admin") {
    return res.redirect("/pages/dashboard.html");
  }
  return next();
}

// Booking requires a confirmed address only when the feature is switched on,
// so existing accounts and installations keep working unchanged.
async function requireVerifiedEmail(req, res, next) {
  if (process.env.REQUIRE_EMAIL_VERIFICATION !== "true") {
    return next();
  }

  try {
    const user = await User.findById(req.session.userId).select("isEmailVerified");
    if (!user) {
      return fail(res, 401, "Bu əməliyyat üçün daxil olmalısınız.");
    }
    if (!user.isEmailVerified) {
      return fail(
        res,
        403,
        "Rezervasiya etmək üçün əvvəlcə e-poçt ünvanınızı təsdiqləyin. Təsdiq linkini hesabınızın bölməsindən yenidən göndərə bilərsiniz."
      );
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

const isLoggedIn = requireAuth;
const isAdmin = requireRole("admin");

module.exports = {
  requireAuth,
  requireRole,
  requireAdminPage,
  requireVerifiedEmail,
  isLoggedIn,
  isAdmin,
};
