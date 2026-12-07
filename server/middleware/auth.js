const { fail } = require("../utils/response");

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

const isLoggedIn = requireAuth;
const isAdmin = requireRole("admin");

module.exports = { requireAuth, requireRole, requireAdminPage, isLoggedIn, isAdmin };
