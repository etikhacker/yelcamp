require("dotenv").config();

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const mongoSanitize = require("express-mongo-sanitize");
const { rateLimit } = require("express-rate-limit");

const { connectDatabase } = require("./config/db");
const { createSessionMiddleware } = require("./config/session");
const { requireAdminPage } = require("./middleware/auth");
const { csrfProtection } = require("./middleware/csrf");
const { apiNotFound, pageNotFound, errorHandler } = require("./middleware/errorHandler");
const apiRoutes = require("./routes");
const Place = require("./models/Place");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const ADMIN_PAGES_DIR = path.join(__dirname, "..", "admin-pages");

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda sorğu göndərildi. Bir az sonra yenidən cəhd edin.",
  },
});

function createApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          frameAncestors: ["'self'"],
          imgSrc: ["'self'", "data:", "https:", "https://*.tile.openstreetmap.org"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https:"],
          styleSrcAttr: ["'unsafe-inline'"],
          fontSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
    })
  );

  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use(mongoSanitize());
  app.use(createSessionMiddleware());

  app.use("/api", apiLimiter, csrfProtection, apiRoutes);
  app.use("/api", apiNotFound);

  app.get("/admin", requireAdminPage, (req, res) => {
    res.sendFile(path.join(ADMIN_PAGES_DIR, "admin.html"));
  });
  app.get("/admin/:page", requireAdminPage, (req, res, next) => {
    const page = req.params.page;
    if (!/^[a-z0-9-]+\.html$/i.test(page)) {
      return next();
    }
    res.sendFile(path.join(ADMIN_PAGES_DIR, page));
  });
  app.use("/admin-pages", requireAdminPage, express.static(ADMIN_PAGES_DIR));

  // A place whose slug changed keeps working through a permanent redirect.
  app.get("/pages/place.html", async (req, res, next) => {
    const slug = String(req.query.slug || "").trim().toLowerCase();
    if (!slug) {
      return next();
    }

    try {
      const place = await Place.findOne({ oldSlugs: slug, deletedAt: null, isActive: true })
        .select("slug")
        .lean();
      if (place && place.slug && place.slug !== slug) {
        return res.redirect(301, `/pages/place.html?slug=${encodeURIComponent(place.slug)}`);
      }
      return next();
    } catch (error) {
      return next(error);
    }
  });

  app.use(express.static(PUBLIC_DIR));

  app.use(pageNotFound);
  app.use(errorHandler);

  return app;
}

async function start() {
  await connectDatabase(process.env.MONGO_URI);
  console.log("MongoDB bağlantısı quruldu.");

  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || "127.0.0.1";
  const app = createApp();

  app.listen(PORT, HOST, () => {
    console.log(`YellCamp server: http://${HOST}:${PORT}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Server start failed:", error.message);
    process.exit(1);
  });
}

module.exports = { createApp, start };
