// server.js (ESM version)
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

// Route imports
import authRoutes from "./routes/auth.js";
import filesRoutes from "./routes/files.js";
import notificationsRoutes from "./routes/notifications.js";
import adminRoutes from "./routes/admin.js";
import assignRoutes from "./routes/assign.js";
import teacherRoutes from "./routes/teacher.js";       // ✅ Added
import departmentRoutes from "./routes/department.js"; // ✅ Added

dotenv.config();

// ✅ Fix __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Middleware
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// ✅ CORS
app.use(
  cors({
    origin: [
  "http://localhost:5000",
  "https://e-route-backend.onrender.com"
],
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

// ✅ Serve uploads folder
app.use("/uploads", express.static("uploads"));

// ✅ Serve frontend HTML files
app.use(express.static(path.join(__dirname, "frontend")));

// ✅ Connect to MongoDB
mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/eroute", {
  serverSelectionTimeoutMS: 30000,
  socketTimeoutMS: 45000,
})
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ DB error:", err));

// ✅ Routes
app.use("/api/auth", authRoutes);
app.use("/api/files", filesRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/assign", assignRoutes);
app.use("/api/teachers", teacherRoutes);       // ✅ Added
app.use("/api/departments", departmentRoutes); // ✅ Added

// Health check
app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "E-Route Backend Running!" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📱 Frontend: http://localhost:${PORT}/login.html`);
  console.log(`📱 Uploads: http://localhost:${PORT}/uploads/`);
});

export default app;