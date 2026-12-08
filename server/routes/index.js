const express = require("express");
const { ok } = require("../utils/response");

const authRoutes = require("./authRoutes");
const placeRoutes = require("./placeRoutes");
const tourRoutes = require("./tourRoutes");
const reviewRoutes = require("./reviewRoutes");
const favoriteRoutes = require("./favoriteRoutes");
const bookingRoutes = require("./bookingRoutes");
const accountRoutes = require("./accountRoutes");
const adminRoutes = require("./adminRoutes");
const contactRoutes = require("./contactRoutes");
const faqRoutes = require("./faqRoutes");
const taxonomyController = require("../controllers/taxonomyController");

const router = express.Router();

router.get("/health", (req, res) => {
  return ok(
    res,
    { status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() },
    "Server işləyir."
  );
});

router.use("/auth", authRoutes);
router.use("/places", placeRoutes);
router.use("/tours", tourRoutes);
router.use("/reviews", reviewRoutes);
router.use("/favorites", favoriteRoutes);
router.use("/bookings", bookingRoutes);
router.use("/account", accountRoutes);
router.use("/admin", adminRoutes);
router.use("/contact", contactRoutes);
router.use("/faqs", faqRoutes);

router.get("/categories", taxonomyController.listPublic("categories"));
router.get("/regions", taxonomyController.listPublic("regions"));

module.exports = router;
