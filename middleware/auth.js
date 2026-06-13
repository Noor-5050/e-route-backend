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
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
};

// ✅ Allows BOTH HOD and Admin roles
const hodOnly = (req, res, next) => {
  const role = req.user?.role?.toLowerCase();
  if (!req.user || (role !== "hod" && role !== "admin")) {
    return res.status(403).json({ success: false, message: "Access denied. HODs and Admins only." });
  }
  next();
};

// ✅ Allows Admin role only
const adminOnly = (req, res, next) => {
  const role = req.user?.role?.toLowerCase();
  if (!req.user || role !== "admin") {
    return res.status(403).json({ success: false, message: "Access denied. Admins only." });
  }
  next();
};

export { protect, hodOnly, adminOnly };