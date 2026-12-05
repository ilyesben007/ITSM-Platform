const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin.controller");
const { verifyToken } = require("../middleware/auth.middleware");
const { requireAdmin } = require("../middleware/admin.middleware");

router.use(verifyToken, requireAdmin);

router.get("/stats", adminController.getStats);
router.get("/config", adminController.getConfig);

module.exports = router;