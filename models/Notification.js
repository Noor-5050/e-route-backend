// models/Notification.js
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  message: String,
  // ✅ FIXED — added "revised", "reply", "deleted" to enum
  type: { type: String, enum: ["approved", "rejected", "signup", "assigned", "revised", "reply", "deleted"] },
  recipientRole: { type: String, enum: ["HOD", "Teacher", "Admin"] },
  recipientId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  read: { type: Boolean, default: false }
});

const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);

export default Notification;