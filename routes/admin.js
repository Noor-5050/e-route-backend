// routes/admin.js
import express from "express";
import User from "../models/user.js";
import File from "../models/File.js";
import Notification from "../models/Notification.js";
import { protect, hodOnly } from "../middleware/auth.js";

const router = express.Router();

// ✅ All admin routes protected — HOD only
router.use(protect, hodOnly);

// ✅ Delete File
router.post("/deleteFile", async (req, res) => {
  try {
    const { fileName } = req.body;
    const file = await File.findOne({ fileName });

    if (!file) {
      return res.status(404).json({ message: `File '${fileName}' not found.` });
    }

    await File.deleteOne({ fileName });

    // ✅ Notify HOD that a file was deleted
    await Notification.create({
      message: `🗑️ File "${fileName}" was deleted by HOD.`,
      type: "deleted",
      recipientRole: "HOD",
      recipientId: req.user.userId.toString()
    });

    res.json({ message: `File '${fileName}' deleted successfully.` });
  } catch (err) {
    res.status(500).json({ message: "Error deleting file." });
  }
});

// ✅ Delete User
router.post("/deleteUser", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: `User with email '${email}' not found.` });
    }

    const userName       = user.name;
    const userDepartment = user.department;
    const userId         = user._id;

    // ✅ Delete all their files and notifications first
    await File.deleteMany({ teacher: userId });
    await Notification.deleteMany({ recipientId: userId.toString() });
    await User.deleteOne({ email });

    // ✅ Notify HOD that a user was deleted
    await Notification.create({
      message: `🗑️ User "${userName}" (${userDepartment}) was deleted by HOD.`,
      type: "deleted",
      recipientRole: "HOD",
      recipientId: req.user.userId.toString()
    });

    res.json({ message: `User '${userName}' deleted successfully.` });
  } catch (err) {
    res.status(500).json({ message: "Error deleting user." });
  }
});

export default router;