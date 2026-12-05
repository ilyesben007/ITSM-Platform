const express = require("express");
const router = express.Router();
const { getManagerStats, getActiveTechnicianTicketsCount, getManagerTechnicianWorkload } = require("../controllers/manager.controller");
const { verifyToken } = require("../middleware/auth.middleware");

const requireManager = (req, res, next) => {
  if (req.user?.role !== "manager") {
    return res.status(403).json({ error: "Accès réservé aux responsables." });
  }
  return next();
};

// Route to fetch all stats for the logged-in manager
router.get("/stats/:managerId", getManagerStats);

// Route to fetch active tickets count for a technician
router.get("/technician/:techId/active-count", getActiveTechnicianTicketsCount);
router.get("/technicians/workload", verifyToken, requireManager, getManagerTechnicianWorkload);

module.exports = router;