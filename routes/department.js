// routes/department.js
import express from "express";
import User from "../models/user.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// ✅ GET /api/departments
router.get("/", protect, async (req, res) => {
  try {
    console.log('Fetching departments for user:', req.user);
    
    // ✅ Get all unique department names from Teacher users only
    const departments = await User.distinct("department", {
      role: { $in: ["Teacher", "teacher"] },
      isActive: true
    });

    console.log('Found departments:', departments);

    // ✅ Return as array of objects: [{ name: "Computer Science" }, ...]
    const formatted = departments.map(dept => ({ name: dept }));

    res.json(formatted);
  } catch (error) {
    console.error("Failed to load departments:", error);
    res.status(500).json({ error: "Failed to load departments" });
  }
});

export default router;