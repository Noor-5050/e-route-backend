// server.js (ESM version)
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

// Route imports
import authRoutes         from "./routes/auth.js";
import filesRoutes        from "./routes/files.js";
import notificationsRoutes from "./routes/notifications.js";
import adminRoutes        from "./routes/admin.js";
import assignRoutes       from "./routes/assign.js";
import teacherRoutes      from "./routes/teacher.js";
import departmentRoutes   from "./routes/department.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();

// Middleware
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// CORS
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization"]
}));

// Static folders
app.use("/uploads", express.static("uploads"));
app.use(express.static(path.join(__dirname, "frontend")));

// MongoDB Connection
// MongoDB Connection
mongoose.connect(process.env.MONGO_URI, {
  serverSelectionTimeoutMS: 30000,
  socketTimeoutMS: 45000,
})
  .then(() => console.log("✅ MongoDB connected via .env"))
  .catch((err) => console.error("❌ DB connection error:", err));

  
// Routes
app.use("/api/auth",          authRoutes);
app.use("/api/files",         filesRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/admin",         adminRoutes);
app.use("/api/assign",        assignRoutes);
app.use("/api/teachers",      teacherRoutes);
app.use("/api/departments",   departmentRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "E-Route Backend Running!" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📱 Frontend: http://localhost:${PORT}/login.html`);
});

export default app;