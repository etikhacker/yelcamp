const express = require("express");
const { body } = require("express-validator");
const { rateLimit } = require("express-rate-limit");
const authController = require("../controllers/authController");
const passwordController = require("../controllers/passwordController");
const { requireAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");

const router = express.Router();

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda qeydiyyat cəhdi. Bir az sonra yenidən cəhd edin.",
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda giriş cəhdi. 15 dəqiqə sonra yenidən cəhd edin.",
  },
});

const forgotLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda şifrə bərpası cəhdi. Bir saat sonra yenidən cəhd edin.",
  },
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda cəhd. 15 dəqiqə sonra yenidən yoxlayın.",
  },
});

const verificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: "Çox sayda e-poçt təsdiqi cəhdi. Bir saat sonra yenidən cəhd edin.",
  },
});

const registerValidation = [
  body("name")
    .trim()
    .isLength({ min: 2, max: 80 })
    .withMessage("Ad 2-80 simvol arasında olmalıdır."),
  body("email")
    .trim()
    .isEmail()
    .withMessage("Düzgün e-poçt ünvanı daxil edin.")
    .isLength({ max: 160 })
    .withMessage("E-poçt 160 simvoldan uzun ola bilməz."),
  body("password")
    .isLength({ min: 8, max: 128 })
    .withMessage("Şifrə ən azı 8 simvol olmalıdır."),
];

const loginValidation = [
  body("email")
    .trim()
    .isEmail()
    .withMessage("Düzgün e-poçt ünvanı daxil edin."),
  body("password").notEmpty().withMessage("Şifrə tələb olunur."),
];

const forgotValidation = [
  body("email")
    .trim()
    .isEmail()
    .withMessage("Düzgün e-poçt ünvanı daxil edin.")
    .isLength({ max: 160 })
    .withMessage("E-poçt 160 simvoldan uzun ola bilməz."),
];

const resetValidation = [
  body("password")
    .isLength({ min: 8, max: 128 })
    .withMessage("Şifrə ən azı 8 simvol olmalıdır."),
];

router.post("/register", registerLimiter, registerValidation, validate, authController.register);
router.post("/login", loginLimiter, loginValidation, validate, authController.login);
router.post("/logout", authController.logout);
router.get("/me", authController.me);

router.post(
  "/forgot-password",
  forgotLimiter,
  forgotValidation,
  validate,
  passwordController.forgotPassword
);
router.post(
  "/reset-password/:token",
  resetLimiter,
  resetValidation,
  validate,
  passwordController.resetPassword
);
router.post(
  "/verify-email/:token",
  verificationLimiter,
  passwordController.verifyEmail
);
router.post(
  "/resend-verification",
  requireAuth,
  verificationLimiter,
  passwordController.resendVerification
);

module.exports = router;
