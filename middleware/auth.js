import jwt from "jsonwebtoken";

const protect = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Access denied. No token provided."
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET missing in environment variables");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = decoded;
    next();

  } catch (err) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token."
    });
  }
};

// Only allows HOD role
const hodOnly = (req, res, next) => {
  if (!req.user || req.user.role?.toLowerCase() !== "hod") {
    return res.status(403).json({
      success: false,
      message: "Access denied. HODs only."
    });
  }
  next();
};

export { protect, hodOnly };