const express = require("express");
const { body } = require("express-validator");
const reviewController = require("../controllers/reviewController");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const reviewValidation = [
  body("rating").isInt({ min: 1, max: 5 }).withMessage("Reytinq 1-5 arasında tam ədəd olmalıdır.").toInt(),
  body("comment")
    .trim()
    .isLength({ min: 2, max: 1000 })
    .withMessage("Rəy 2-1000 simvol arasında olmalıdır."),
];

router.use(requireAuth);

router.get("/mine", reviewController.listMine);
router.put("/:id", reviewValidation, validate, reviewController.update);
router.delete("/:id", reviewController.remove);

module.exports = router;
