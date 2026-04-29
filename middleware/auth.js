// middleware/auth.js
import jwt from "jsonwebtoken";

const protect = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({ success: false, message: "Access denied. No token provided." });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "super-secret-key-2026-change-this"
    );

    req.user = decoded; // { userId, email, role, department }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
};

// ✅ Only allows HOD role to access the route
const hodOnly = (req, res, next) => {
  if (!req.user || req.user.role.toLowerCase() !== "hod") {
    return res.status(403).json({ success: false, message: "Access denied. HODs only." });
  }
  next();
};

export { protect, hodOnly };