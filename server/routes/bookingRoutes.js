const express = require("express");
const { rateLimit } = require("express-rate-limit");
const bookingController = require("../controllers/bookingController");
const { requireAuth, requireVerifiedEmail } = require("../middleware/auth");

const router = express.Router();

const payLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda ödəniş cəhdi. Bir az sonra yenidən cəhd edin.",
  },
});

router.use(requireAuth);

router.post("/", requireVerifiedEmail, bookingController.create);
router.get("/my", bookingController.listMine);
router.get("/:id", bookingController.getById);
router.put("/:id/cancel", bookingController.cancel);
router.post("/:id/pay", payLimiter, bookingController.pay);

module.exports = router;