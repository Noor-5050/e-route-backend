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
      process.env.JWT_SECRET || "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"
    );
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
};

// Only allows HOD role
const hodOnly = (req, res, next) => {
  if (!req.user || req.user.role.toLowerCase() !== "hod") {
    return res.status(403).json({ success: false, message: "Access denied. HODs only." });
  }
  next();
};

export { protect, hodOnly };