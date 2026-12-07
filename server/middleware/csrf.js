const { fail } = require("../utils/response");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get("origin");
  if (origin) {
    const expected = `${req.protocol}://${req.get("host")}`;
    if (origin !== expected) {
      return fail(res, 403, "Sorğunun mənbəyi təsdiqlənmədi (CSRF).");
    }
  }

  if (req.get("x-requested-with") !== "XMLHttpRequest") {
    return fail(res, 403, "Sorğu təsdiqlənmədi (CSRF).");
  }

  return next();
}

module.exports = { csrfProtection };
