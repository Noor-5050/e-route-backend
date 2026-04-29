// routes/notifications.js
import express from "express";
import Notification from "../models/Notification.js";

const router = express.Router();

// NEW: Get notifications by role (teacher sees theirs, HOD sees theirs)
router.get("/by-role", async (req, res) => {
  try {
    const { role, userId } = req.query;
    let filter = {};
    
    if (role === 'teacher') {
      filter = { recipientId: userId };
    } else if (role === 'hod') {
      filter = { recipientId: userId };
    }
    
    const notifications = await Notification.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, notifications });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed" });
  }
});

// ✅ Mark a notification as read
router.put("/:id/read", async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await Notification.findByIdAndUpdate(
      id,
      { read: true },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    res.json({ success: true, notification });
  } catch (err) {
    console.error("Mark read error:", err);
    res.status(500).json({ success: false, message: "Failed to update notification" });
  }
});

// ✅ Create a new notification
router.post("/", async (req, res) => {
  try {
    const { message, type, recipientRole, recipientId } = req.body;
    const notification = new Notification({ message, type, recipientRole, recipientId });
    await notification.save();
    res.json({ success: true, notification });
  } catch (err) {
    console.error("Create notification error:", err);
    res.status(500).json({ success: false, message: "Failed to create notification" });
  }
});
// NEW: Mark all notifications as read for a user
router.put("/mark-all-read", async (req, res) => {
  try {
    const { userId } = req.body;
    await Notification.updateMany(
      { recipientId: userId, read: false },
      { read: true }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});
export default router;