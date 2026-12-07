const { fail } = require("../utils/response");

function apiNotFound(req, res) {
  return fail(res, 404, "API ünvanı tapılmadı.");
}

function pageNotFound(req, res) {
  return res
    .status(404)
    .sendFile(require("path").join(__dirname, "..", "..", "public", "pages", "404.html"));
}

// Central JSON error handler. Express recognises it by its four arguments.
function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === "entity.parse.failed") {
    return fail(res, 400, "Göndərilən JSON düzgün deyil.");
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return fail(res, 400, "Göndərilən məlumat düzgün deyil.");
  }
  if (error.name === "MulterError") {
    if (error.code === "LIMIT_FILE_SIZE") {
      return fail(res, 400, "Şəkil ölçüsü 3 MB-dan böyük ola bilməz.");
    }
    if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") {
      return fail(res, 400, "Ən çox 5 şəkil yükləmək olar.");
    }
    return fail(res, 400, "Şəkil yükləmə xətası.");
  }
  if (error && typeof error.message === "string" && /JPG, PNG və WebP/i.test(error.message)) {
    return fail(res, 400, error.message);
  }

  if (process.env.NODE_ENV !== "production") {
    console.error("Unexpected error:", error);
  } else {
    console.error("Unexpected error:", error && error.message ? error.message : "unknown");
  }
  return fail(res, 500, "Serverdə xəta baş verdi.");
}

module.exports = { apiNotFound, pageNotFound, errorHandler };
