// routes/assign.js
import express from "express";
import multer from "multer";
import fs from "fs";
import { google } from "googleapis";
import Notification from "../models/Notification.js";
import File from "../models/File.js";
import User from "../models/user.js";
import { protect, hodOnly } from "../middleware/auth.js";
import { getNextId } from "../utils/getNextId.js";

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error("Only PDF, DOC, and DOCX files are allowed"));
  }
});

const getDriveClient = () => {
  // ── DEBUG: log key loading ──
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  console.log("=== DRIVE DEBUG ===");
  console.log("EMAIL:", process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  console.log("FOLDER_ID:", process.env.GOOGLE_DRIVE_FOLDER_ID);
  console.log("KEY defined:", !!rawKey);
  console.log("KEY length (raw):", rawKey?.length);

  if (!rawKey) throw new Error("GOOGLE_PRIVATE_KEY is missing from .env");

  // Handle both cases:
  // 1. Key has literal \n strings (needs replace)
  // 2. Key already has real newlines (replace is harmless)
  const privateKey = rawKey.replace(/\\n/g, "\n");
  console.log("KEY length (processed):", privateKey.length);
  console.log("KEY starts with:", privateKey.substring(0, 40));
  console.log("KEY ends with:", privateKey.substring(privateKey.length - 40));
  console.log("===================");

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: privateKey
    },
    scopes: ["https://www.googleapis.com/auth/drive"]
  });
  return google.drive({ version: "v3", auth });
};

const uploadToDrive = async (filePath, fileName, mimeType) => {
  const drive = getDriveClient();

  console.log("Uploading to Drive:", fileName, "| mimeType:", mimeType);
  console.log("Local file exists:", fs.existsSync(filePath), "| path:", filePath);

  const response = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [process.env.GOOGLE_DRIVE_FOLDER_ID]
    },
    media: {
      mimeType,
      body: fs.createReadStream(filePath)
    },
    fields: "id, webViewLink"
  });

  console.log("Drive upload success! File ID:", response.data.id);

  await drive.permissions.create({
    fileId: response.data.id,
    requestBody: { role: "reader", type: "anyone" }
  });

  return {
    driveFileId: response.data.id,
    driveLink: response.data.webViewLink
  };
};

// ─────────────────────────────────────────────
// HOD: Assign file to a teacher
// POST /api/assign/upload
// ─────────────────────────────────────────────
router.post("/upload", protect, hodOnly, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: "No file uploaded" });
    }

    const { department, teacherId, notes } = req.body;

    if (!department || !teacherId) {
      return res.status(400).json({ success: false, error: "Department and teacher are required" });
    }

    const teacherUser = await User.findOne({
      _id: teacherId,
      department,
      role: { $in: ["Teacher", "teacher"] }
    });

    if (!teacherUser) {
      return res.status(404).json({ success: false, error: "Teacher not found in this department" });
    }

    // Upload to Google Drive
    let driveFileId = null;
    let driveLink   = null;

    try {
      const driveResult = await uploadToDrive(req.file.path, req.file.originalname, req.file.mimetype);
      driveFileId = driveResult.driveFileId;
      driveLink   = driveResult.driveLink;
      // Only delete local file after successful Drive upload
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      console.log("✅ Drive upload complete, local file deleted");
    } catch (driveError) {
      // Log the FULL error so we can see exactly what went wrong
      console.error("❌ Google Drive upload FAILED");
      console.error("Error name:", driveError.name);
      console.error("Error message:", driveError.message);
      console.error("Error code:", driveError.code);
      console.error("Error status:", driveError.status);
      if (driveError.errors) console.error("Error details:", JSON.stringify(driveError.errors, null, 2));
      // Fall back to local storage
      driveLink = `/uploads/${req.file.filename}`;
      console.log("⚠️  Falling back to local storage:", driveLink);
    }

    // Get next sequential file ID
    const fileSeqId = await getNextId("file");

    const newAssignment = new File({
      fileSeqId,
      fileName:   req.file.originalname,
      fileId:     driveFileId || req.file.filename,
      department,
      teacher:    teacherUser._id,
      notes,
      assignedBy: req.user.userId,
      fileUrl:    driveLink
    });

    await newAssignment.save();

    await Notification.create({
      message:       `New file assigned to you: ${req.file.originalname}`,
      type:          "assigned",
      recipientRole: "Teacher",
      recipientId:   teacherUser._id.toString()
    });

    res.json({
      success:   true,
      message:   driveFileId
        ? "File uploaded to Google Drive & assigned successfully!"
        : "File assigned (saved locally — Drive upload failed, check server logs)",
      fileSeqId,
      driveLink,
      usedDrive: !!driveFileId
    });

  } catch (err) {
    console.error("Assign upload error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;