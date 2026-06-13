// routes/auth.js
import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import User from "../models/user.js";
import Notification from "../models/Notification.js";
import File from "../models/File.js";

const router = express.Router();

// ✅ REGISTER
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;

    if (!name || !email || !password || !role || !department) {
      return res.status(400).json({ success: false, error: "All fields required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, error: "User already exists with this email" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      name,
      email,
      password: hashedPassword,
      role,
      department
    });

    await user.save();

    // ✅ Notify HOD of new signup
    await Notification.create({
      message: `New teacher signed up: ${name} (${department})`,
      type: "signup",
      recipientRole: "HOD",
      recipientId: "broadcast"
    });

    res.json({
      success: true,
      message: "Registration successful! Please login."
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ success: false, error: "Server error" });
  }
});

// ✅ LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, error: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: "Invalid credentials" });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = jwt.sign(
      {
        userId: user._id,
        email: user.email,
        role: user.role,
        department: user.department
      },
      process.env.JWT_SECRET || "super-secret-key-2026-change-this",
      { expiresIn: "24h" }
    );

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      }
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, error: "Server error" });
  }
});

// ✅ FORGOT PASSWORD (mock)
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: "No account found with this email" });
    }
    res.json({
      success: true,
      message: "Password reset link sent to your email (mock)"
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ✅ GET PROFILE
router.get("/profile", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token)
      return res.status(401).json({ success: false, message: "No token provided" });

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "super-secret-key-2026-change-this"
    );

    const user = await User.findById(decoded.userId).select("-password");
    if (!user)
      return res.status(404).json({ success: false, message: "User not found" });

    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ✅ UPDATE PROFILE
router.put("/profile", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token)
      return res.status(401).json({ success: false, message: "No token provided" });

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "super-secret-key-2026-change-this"
    );

    const user = await User.findById(decoded.userId);
    if (!user)
      return res.status(404).json({ success: false, message: "User not found" });

    const { name, email, department, password, currentPassword } = req.body;

    // ✅ Role is NEVER updated — prevents privilege escalation
    if (name)       user.name       = name;
    if (department) user.department = department;

    if (email && email !== user.email) {
      const emailTaken = await User.findOne({ email, _id: { $ne: user._id } });
      if (emailTaken) {
        return res.status(400).json({ success: false, message: "This email is already in use." });
      }
      user.email = email;
    }

    if (password) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: "Current password is required to set a new password."
        });
      }
      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: "Current password is incorrect."
        });
      }
      user.password = await bcrypt.hash(password, 10);
    }

    await user.save();

    res.json({
      success: true,
      message: password ? "Password changed successfully." : "Profile updated successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      }
    });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ✅ DELETE ACCOUNT
router.delete("/delete-account", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token)
      return res.status(401).json({ success: false, message: "No token provided" });

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "super-secret-key-2026-change-this"
    );

    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: "Password is required to delete account." });
    }

    const user = await User.findById(decoded.userId);
    if (!user)
      return res.status(404).json({ success: false, message: "User not found" });

    // ✅ Verify password before deleting anything
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect password." });
    }

    const userId = decoded.userId;

    // ✅ Delete user's assigned files from MongoDB
    await File.deleteMany({ teacher: userId });

    // ✅ Delete user's notifications from MongoDB
    await Notification.deleteMany({ recipientId: userId.toString() });

    // ✅ Delete the user account itself
    await User.findByIdAndDelete(userId);

    res.json({
      success: true,
      message: "Account and all associated data deleted successfully."
    });
  } catch (err) {
    console.error("Delete account error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ✅ SIGNOUT
router.post("/signout", (req, res) => {
  res.json({ success: true, message: "Signed out successfully" });
});

export default router;