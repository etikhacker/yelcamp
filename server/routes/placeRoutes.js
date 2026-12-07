const express = require("express");
const { query, body } = require("express-validator");
const placeController = require("../controllers/placeController");
const reviewController = require("../controllers/reviewController");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const Place = require("../models/Place");

const router = express.Router();

const listValidation = [
  query("q").optional().trim().isLength({ max: 100 }).withMessage("Axtarış sözü 100 simvoldan uzun ola bilməz."),
  query("region").optional().trim().isLength({ max: 100 }).withMessage("Region adı 100 simvoldan uzun ola bilməz."),
  query("category").optional().isIn(Place.CATEGORIES).withMessage("Kateqoriya düzgün seçilməyib."),
  query("sort").optional().isIn(["price", "rating", "newest"]).withMessage("Sıralama düzgün seçilməyib."),
  query("page").optional().isInt({ min: 1 }).withMessage("Səhifə nömrəsi 1-dən kiçik ola bilməz.").toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("Limit 1-50 arasında olmalıdır.").toInt(),
];

const reviewValidation = [
  body("rating").isInt({ min: 1, max: 5 }).withMessage("Reytinq 1-5 arasında tam ədəd olmalıdır.").toInt(),
  body("comment")
    .trim()
    .isLength({ min: 2, max: 1000 })
    .withMessage("Rəy 2-1000 simvol arasında olmalıdır."),
];

router.get("/", listValidation, validate, placeController.list);

router.get("/:slug/reviews", reviewController.listByPlace);
router.post("/:slug/reviews", requireAuth, reviewValidation, validate, reviewController.createForPlace);

router.get("/:slug", placeController.getBySlug);

module.exports = router;
