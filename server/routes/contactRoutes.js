const express = require("express");
const { rateLimit } = require("express-rate-limit");
const contactController = require("../controllers/contactController");

const router = express.Router();

// Contact form is public; keep a tight per-IP budget to deter spam.
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda mesaj göndərildi. Bir az sonra yenidən cəhd edin.",
  },
});

router.post("/", contactLimiter, contactController.create);

module.exports = router;
