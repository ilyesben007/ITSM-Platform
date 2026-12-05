const express = require("express");
const router = express.Router();

const userController = require("../controllers/user.controller");
const { verifyToken } = require("../middleware/auth.middleware");
const { requireAdmin } = require("../middleware/admin.middleware");

router.use(verifyToken, requireAdmin);

router.get("/", (req, res, next) => {
  console.log("[ROUTE] GET /api/users hit");
  next();
}, userController.getAllUsers);
router.put("/:id/toggle-active", userController.toggleActive);
router.post("/", userController.createUser); // ajouter utilisateur
router.put("/:id", userController.updateUser); // modifier utilisateur

router.get("/services", userController.getServices);

module.exports = router;