const express = require("express");
const { query } = require("express-validator");
const tourController = require("../controllers/tourController");
const validate = require("../middleware/validate");

const router = express.Router();

const listValidation = [
  query("q").optional().trim().isLength({ max: 100 }).withMessage("Axtarış sözü 100 simvoldan uzun ola bilməz."),
  query("category").optional().trim().isLength({ max: 100 }).withMessage("Kateqoriya adı 100 simvoldan uzun ola bilməz."),
  query("minPrice").optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage("Minimum qiymət mənfi ola bilməz.").toFloat(),
  query("maxPrice").optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage("Maksimum qiymət mənfi ola bilməz.").toFloat(),
  query("duration").optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage("Müddət müsbət tam ədəd olmalıdır.").toInt(),
  query("minDays").optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage("Minimum gün müsbət tam ədəd olmalıdır.").toInt(),
  query("maxDays").optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage("Maksimum gün müsbət tam ədəd olmalıdır.").toInt(),
  query("sort").optional().isIn(["newest", "price", "priceDesc", "duration", "featured"]).withMessage("Sıralama düzgün seçilməyib."),
  query("page").optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage("Səhifə nömrəsi 1-dən kiçik ola bilməz.").toInt(),
  query("limit").optional({ checkFalsy: true }).isInt({ min: 1, max: 50 }).withMessage("Limit 1-50 arasında olmalıdır.").toInt(),
];

router.get("/", listValidation, validate, tourController.list);
router.get("/:slug", tourController.getBySlug);

module.exports = router;
