const jwt = require("jsonwebtoken");

// Use the same secret as your login controller
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key_change_in_prod";

const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"] || req.headers["Authorization"];
  let token = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  } else if (authHeader) {
    token = authHeader;
  }

  if (!token) {
    return res.status(401).json({ message: "Accès refusé. Token manquant." });
  }

  try {
    const verified = jwt.verify(token, process.env.JWT_SECRET || JWT_SECRET);
    req.user = verified;
    next();
  } catch (err) {
    console.error("TOKEN_ERROR", err.message);
    return res.status(401).json({ message: "Token invalide ou expiré." });
  }
};

module.exports = { verifyToken };