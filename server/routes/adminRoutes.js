const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const adminController = require("../controllers/adminController");
const adminTourController = require("../controllers/adminTourController");
const taxonomyController = require("../controllers/taxonomyController");
const contactController = require("../controllers/contactController");
const faqController = require("../controllers/faqController");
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

function imageFileFilter(req, file, cb) {
  const allowedMimes = ["image/jpeg", "image/png", "image/webp"];
  const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!allowedMimes.includes(file.mimetype) || !allowedExts.includes(ext)) {
    return cb(new Error("Yalnız JPG, PNG və WebP şəkillər qəbul edilir."));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024, files: 8 },
  fileFilter: imageFileFilter,
});

const TOUR_UPLOAD_DIR = adminTourController.UPLOAD_DIR;
fs.mkdirSync(TOUR_UPLOAD_DIR, { recursive: true });

const tourStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TOUR_UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomBytes(16).toString("hex")}${ext}`);
  },
});

const uploadTours = multer({
  storage: tourStorage,
  limits: { fileSize: 3 * 1024 * 1024, files: 8 },
  fileFilter: imageFileFilter,
});

const router = express.Router();

router.use(requireRole("admin"));

router.get("/stats", adminController.stats);

router.get("/places", adminController.listPlaces);
router.post("/places/bulk", adminController.bulkUpdatePlaces);
router.post("/places", upload.array("images", 8), adminController.createPlace);
router.put("/places/:id", upload.array("images", 8), adminController.updatePlace);
router.patch("/places/:id/status", adminController.setPlaceStatus);
router.patch("/places/:id/restore", adminController.restorePlace);
router.delete("/places/:id", adminController.deletePlace);

// Image management (order must be declared before the filename routes)
router.put("/places/:id/images/order", adminController.reorderPlaceImages);
router.put("/places/:id/images/:filename/primary", adminController.setPrimaryPlaceImage);
router.delete("/places/:id/images/:filename", adminController.deletePlaceImage);

// Tour packages
router.get("/tours", adminTourController.listTours);
router.get("/tours/:id", adminTourController.getTour);
router.post("/tours", uploadTours.array("images", 8), adminTourController.createTour);
router.put("/tours/:id", uploadTours.array("images", 8), adminTourController.updateTour);
router.patch("/tours/:id/status", adminTourController.setActive);
router.patch("/tours/:id/feature", adminTourController.setFeatured);
router.delete("/tours/:id", adminTourController.deleteTour);

router.get("/users", adminController.listUsers);
router.patch("/users/:id/role", adminController.updateUserRole);
router.patch("/users/:id/block", adminController.updateUserBlock);

router.get("/bookings", adminController.listBookings);
router.patch("/bookings/:id/status", adminController.updateBookingStatus);

router.get("/reviews", adminController.listReviews);
router.delete("/reviews/:id", adminController.deleteReview);

// Contact messages
router.get("/messages/counts", contactController.counts);
router.get("/messages", contactController.list);
router.patch("/messages/:id/read", contactController.setRead);
router.patch("/messages/:id/replied", contactController.setReplied);
router.delete("/messages/:id", contactController.remove);

// FAQ entries
router.get("/faqs", faqController.listAdmin);
router.post("/faqs", faqController.create);
router.put("/faqs/:id", faqController.update);
router.patch("/faqs/:id/order", faqController.reorder);
router.delete("/faqs/:id", faqController.remove);

// Dynamic categories & regions
for (const kind of ["categories", "regions"]) {
  router.get(`/${kind}`, taxonomyController.listAdmin(kind));
  router.post(`/${kind}`, taxonomyController.create(kind));
  router.put(`/${kind}/:id`, taxonomyController.update(kind));
  router.patch(`/${kind}/:id/order`, taxonomyController.reorder(kind));
  router.delete(`/${kind}/:id`, taxonomyController.remove(kind));
}

module.exports = router;