// routes/teacher.js
import express from "express";
import User from "../models/user.js";
import { protect, hodOnly } from "../middleware/auth.js";

const router = express.Router();

// ─────────────────────────────────────────────
// ✅ HOD: Get teachers by department (for assign dropdown)
// GET /api/teachers?department=Computer Science
// ─────────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const { department } = req.query;
    console.log('Fetching teachers for department:', department);

    if (!department) {
      return res.status(400).json({ success: false, error: "Department is required" });
    }

    // ✅ Case-insensitive search for department
    const teachers = await User.find({
      department: { $regex: new RegExp("^" + department + "$", "i") },
      role: { $in: ["Teacher", "teacher"] },
      isActive: true
    }).select("_id name email department");

    console.log('Found teachers:', teachers.length);
    console.log('Teachers:', JSON.stringify(teachers));

    res.json({ success: true, teachers });
  } catch (error) {
    console.error("Error loading teachers:", error);
    res.status(500).json({ success: false, error: "Failed to load teachers" });
  }
});

export default router;