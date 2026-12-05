const express = require("express");
const router  = express.Router();
const multer  = require("multer");
const path    = require("path");
const fs      = require("fs");

const {
  getTicketDetailTech,
  updateTicketStatus,
  sendSolution,
  requestConfirmation,
  closeTicketManually,
  redirectTicket,
  getServices,
  getAllTechniciens,
  getAssignedTickets,
  getEnums,
  deleteAttachment,
  clearSolution,
} = require("../controllers/technicien.controller");
const { verifyToken } = require("../middleware/auth.middleware");

const requireTechnician = (req, res, next) => {
  if (req.user?.role !== "technician") {
    return res.status(403).json({ error: "Accès réservé aux techniciens." });
  }
  return next();
};
const technicianAuth = [verifyToken, requireTechnician];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, `../../uploads/tickets/${req.params.id}`);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${path.basename(file.originalname).replace(/[^\w.-]/g, "_")}`),
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
});

router.get("/tickets/:id", ...technicianAuth, getTicketDetailTech);
router.put("/tickets/:id/status", ...technicianAuth, updateTicketStatus);
router.post("/tickets/:id/send", ...technicianAuth, upload.array("files", 10), sendSolution);
router.put("/tickets/:id/request-confirm", ...technicianAuth, requestConfirmation);
router.put("/tickets/:id/close-manual", ...technicianAuth, upload.array("files", 10), closeTicketManually);
router.put("/tickets/:id/redirect", ...technicianAuth, redirectTicket);
router.get("/services", ...technicianAuth, getServices);
router.get("/techniciens", ...technicianAuth, getAllTechniciens);


router.get("/techniciens/service/:serviceId", ...technicianAuth, async (req, res) => {
  try {
    const prisma = require("../prismaClient");
    const techs = await prisma.user.findMany({
      where: { role: "technician", is_active: true, service_id: parseInt(req.params.serviceId) },
      select: { id: true, name: true, surname: true },
      orderBy: { name: "asc" },
    });
    res.json(techs);
  } catch (err) {
    console.error("Erreur techniciens du service:", err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

router.get("/assigned/:techId", ...technicianAuth, getAssignedTickets);
router.get("/enums",                       getEnums);
router.delete("/attachments/:id", ...technicianAuth, deleteAttachment);
router.put("/tickets/:id/clear-solution", ...technicianAuth, clearSolution);
module.exports = router;