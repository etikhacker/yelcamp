const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const adminController = require("../controllers/adminController");
const { requireRole } = require("../middleware/auth");

const UPLOAD_DIR = adminController.UPLOAD_DIR;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString("hex")}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/jpeg", "image/png", "image/webp"];
    const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!allowedMimes.includes(file.mimetype) || !allowedExts.includes(ext)) {
      return cb(new Error("Yalnız JPG, PNG və WebP şəkillər qəbul edilir."));
    }
    cb(null, true);
  },
});

const router = express.Router();

router.use(requireRole("admin"));

router.get("/stats", adminController.stats);

router.get("/places", adminController.listPlaces);
router.post("/places", upload.array("images", 5), adminController.createPlace);
router.put("/places/:id", upload.array("images", 5), adminController.updatePlace);
router.delete("/places/:id", adminController.deletePlace);

router.get("/users", adminController.listUsers);
router.patch("/users/:id/role", adminController.updateUserRole);
router.patch("/users/:id/block", adminController.updateUserBlock);

router.get("/bookings", adminController.listBookings);
router.patch("/bookings/:id/status", adminController.updateBookingStatus);

router.get("/reviews", adminController.listReviews);
router.delete("/reviews/:id", adminController.deleteReview);

module.exports = router;