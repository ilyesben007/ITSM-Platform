const express = require("express");
const router = express.Router();
const { getProfile } = require("../controllers/profile.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, getProfile);

module.exports = router;