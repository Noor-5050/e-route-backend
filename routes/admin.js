// routes/admin.js
import express from "express";
import bcrypt from "bcrypt";
import User from "../models/user.js";
import File from "../models/File.js";
import Notification from "../models/Notification.js";
import { protect, hodOnly } from "../middleware/auth.js";

const router = express.Router();

// All admin routes protected — HOD only
router.use(protect, hodOnly);

// ─────────────────────────────────────────────
// GET all users (HODs + Teachers)
// GET /api/admin/all-users
// ─────────────────────────────────────────────
router.get("/all-users", async (req, res) => {
  try {
    const users = await User.find().select("-password").sort({ createdAt: 1 });
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: "Error fetching users." });
  }
});

// ─────────────────────────────────────────────
// POST create HOD account
// POST /api/admin/create-hod
// ─────────────────────────────────────────────
router.post("/create-hod", async (req, res) => {
  try {
    const { name, email, password, department, departmentCode, departmentLocation } = req.body;

    if (!name || !email || !password || !department) {
      return res.status(400).json({ success: false, error: "All fields are required." });
    }

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(400).json({ success: false, error: "An account with this email already exists." });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user   = new User({ name, email, password: hashed, role: "HOD", department, departmentCode: departmentCode || '', departmentLocation: departmentLocation || '', isActive: true });
    await user.save();

    await Notification.create({
      message:       `New HOD account created: ${name} (${department})`,
      type:          "signup",
      recipientRole: "HOD",
      recipientId:   req.user.userId.toString()
    });

    res.json({ success: true, message: `HOD account for ${name} created successfully.` });
  } catch (err) {
    console.error("Create HOD error:", err);
    res.status(500).json({ success: false, error: "Server error." });
  }
});

// ─────────────────────────────────────────────
// POST create Teacher account (By Admin/HOD)
// POST /api/admin/create-teacher
// ─────────────────────────────────────────────
router.post("/create-teacher", async (req, res) => {
  try {
    const { name, email, password, department } = req.body;

    // Validation
    if (!name || !email || !password || !department) {
      return res.status(400).json({ success: false, message: "All fields are required." });
    }

    // Check duplicate email
    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(400).json({ success: false, message: "An account with this email already exists." });
    }

    // Passwords hash karna aur sequential user ID lena
    const hashed = await bcrypt.hash(password, 10);
    
    // Agar getNextId import kiya hua hai to theek, nahi to direct unique sequential counter setup
    let seqId = Date.now(); // Fallback sequential ya random fallback agar custom utility run na ho
    try {
      const { getNextId } = await import("../utils/getNextId.js");
      seqId = await getNextId("user");
    } catch(e) {}

    const user = new User({ 
      userId: seqId,
      name, 
      email, 
      password: hashed, 
      role: "Teacher", // Specifying role automatically
      department, 
      isActive: true 
    });
    
    await user.save();

    // Notification generate karna
    await Notification.create({
      message:       `🆕 New Teacher account created by Admin: ${name} (${department})`,
      type:          "signup",
      recipientRole: "HOD",
      recipientId:   req.user.userId.toString()
    });

    res.json({ success: true, message: `Teacher profile for ${name} registered successfully.` });
  } catch (err) {
    console.error("Create Teacher error:", err);
    res.status(500).json({ success: false, message: "Server error while creating teacher." });
  }
});


// ─────────────────────────────────────────────
// DELETE user by ID (HOD or Teacher)
// DELETE /api/admin/delete-user/:id
// ─────────────────────────────────────────────
router.delete("/delete-user/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const { name, department, _id } = user;

    // Delete their files and notifications too
    await File.deleteMany({ teacher: _id });
    await Notification.deleteMany({ recipientId: _id.toString() });
    await User.findByIdAndDelete(_id);

    await Notification.create({
      message:       `🗑️ User "${name}" (${department}) was deleted by Admin.`,
      type:          "deleted",
      recipientRole: "HOD",
      recipientId:   req.user.userId.toString()
    });

    res.json({ success: true, message: `"${name}" deleted successfully.` });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ success: false, message: "Error deleting user." });
  }
});

// ─────────────────────────────────────────────
// PUT toggle user active/inactive
// PUT /api/admin/toggle-user/:id
// ─────────────────────────────────────────────
router.put("/toggle-user/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      success:  true,
      isActive: user.isActive,
      message:  `${user.name} has been ${user.isActive ? "activated" : "deactivated"}.`
    });
  } catch (err) {
    console.error("Toggle user error:", err);
    res.status(500).json({ success: false, message: "Error updating user status." });
  }
});

// ─────────────────────────────────────────────
// DELETE file by ID (admin override)
// DELETE /api/admin/deleteFile/:id
// ─────────────────────────────────────────────
router.delete("/deleteFile/:id", async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ success: false, message: "File not found." });

    const { fileName } = file;
    await File.findByIdAndDelete(req.params.id);

    await Notification.create({
      message:       `🗑️ File "${fileName}" was deleted by Admin.`,
      type:          "deleted",
      recipientRole: "HOD",
      recipientId:   req.user.userId.toString()
    });

    res.json({ success: true, message: `"${fileName}" deleted successfully.` });
  } catch (err) {
    console.error("Delete file error:", err);
    res.status(500).json({ success: false, message: "Error deleting file." });
  }
});

// ─────────────────────────────────────────────
// GET search files by name (for delete file search)
// GET /api/admin/searchFiles?q=...
// ─────────────────────────────────────────────
router.get("/searchFiles", async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json({ files: [] });

    const files = await File.find({
      fileName: { $regex: q, $options: "i" }
    })
      .populate("teacher", "name")
      .select("fileName department status fileSeqId")
      .limit(10);

    res.json({ success: true, files });
  } catch (err) {
    res.status(500).json({ success: false, message: "Search error." });
  }
});

// ─────────────────────────────────────────────
// POST create department (stored as a User distinct value — no separate collection needed)
// POST /api/admin/create-department
// ─────────────────────────────────────────────
router.post("/create-department", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: "Department name required." });

    // Check if department already exists among users
    const exists = await User.findOne({ department: { $regex: `^${name}$`, $options: "i" } });
    if (exists) return res.json({ success: false, message: "Department already exists." });

    // Departments are derived from users — create a placeholder HOD entry is not ideal
    // Instead just return success — admin can add department when creating HOD account
    res.json({ success: true, message: `Department "${name}" noted. Assign it when creating a HOD.` });
  } catch (err) {
    res.status(500).json({ success: false, message: "Error." });
  }
});

// ─────────────────────────────────────────────
// KEPT from original — Delete user by email (used by old admin.html)
// POST /api/admin/deleteUser
// ─────────────────────────────────────────────
router.post("/deleteUser", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required." });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: `User with email '${email}' not found.` });

    await File.deleteMany({ teacher: user._id });
    await Notification.deleteMany({ recipientId: user._id.toString() });
    await User.deleteOne({ email });

    await Notification.create({
      message:       `🗑️ User "${user.name}" (${user.department}) was deleted by Admin.`,
      type:          "deleted",
      recipientRole: "HOD",
      recipientId:   req.user.userId.toString()
    });

    res.json({ message: `User '${user.name}' deleted successfully.` });
  } catch (err) {
    res.status(500).json({ message: "Error deleting user." });
  }
});

// GET /api/admin/all-files — Admin dashboard: sab HODs ki sab files
router.get("/all-files", async (req, res) => {
  try {
    const files = await File.find()
      .populate("teacher", "name email department")
      .populate("assignedBy", "name")
      .sort({ createdAt: -1 });
    res.json({ success: true, files });
  } catch (err) {
    res.status(500).json({ success: false, message: "Error." });
  }
});

export default router;