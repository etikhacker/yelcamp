const express = require("express");
const { body } = require("express-validator");
const accountController = require("../controllers/accountController");
const bookingController = require("../controllers/bookingController");
const validate = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const profileValidation = [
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
];

const passwordValidation = [
  body("currentPassword").notEmpty().withMessage("Köhnə parol tələb olunur."),
  body("newPassword")
    .isLength({ min: 8, max: 128 })
    .withMessage("Yeni parol ən azı 8 simvol olmalıdır."),
];

router.use(requireAuth);

router.get("/profile", accountController.getProfile);
router.put("/profile", profileValidation, validate, accountController.updateProfile);
router.put("/password", passwordValidation, validate, accountController.changePassword);
router.delete("/", accountController.removeAccount);
router.get("/bookings", bookingController.listMine);

module.exports = router;
