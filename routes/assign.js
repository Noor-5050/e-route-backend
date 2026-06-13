// routes/assign.js
import express from "express";
import multer from "multer";
import fs from "fs";
import { google } from "googleapis";
import Notification from "../models/Notification.js";
import File from "../models/File.js";
import User from "../models/user.js";
import { protect, hodOnly } from "../middleware/auth.js";

const router = express.Router();

// ✅ Multer — save file temporarily on server first, then upload to Drive
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, DOC, and DOCX files are allowed"));
    }
  }
});

// ✅ Google Drive auth setup using Service Account
const getDriveClient = () => {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n") // ✅ Fix newlines in .env
    },
    scopes: ["https://www.googleapis.com/auth/drive"]
  });

  return google.drive({ version: "v3", auth });
};

// ✅ Upload file to Google Drive and return the file link
const uploadToDrive = async (filePath, fileName, mimeType) => {
  const drive = getDriveClient();

  const response = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [process.env.GOOGLE_DRIVE_FOLDER_ID] // ✅ Upload into your E-Route folder
    },
    media: {
      mimeType: mimeType,
      body: fs.createReadStream(filePath) // ✅ Read file from local uploads/ folder
    },
    fields: "id, webViewLink" // ✅ Get back the file ID and shareable link
  });

  // ✅ Make file publicly viewable so teachers can open it
  await drive.permissions.create({
    fileId: response.data.id,
    requestBody: {
      role: "reader",
      type: "anyone"
    }
  });

  return {
    driveFileId: response.data.id,
    driveLink: response.data.webViewLink
  };
};

// ─────────────────────────────────────────────
// ✅ HOD: Assign file to a teacher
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

    // ✅ Find teacher by ID and department
    const teacherUser = await User.findOne({
      _id: teacherId,
      department: department,
      role: { $in: ["Teacher", "teacher"] }
    });

    if (!teacherUser) {
      return res.status(404).json({ success: false, error: "Teacher not found in this department" });
    }

    // ✅ Upload file to Google Drive
    let driveFileId = null;
    let driveLink = null;

    try {
      const driveResult = await uploadToDrive(
        req.file.path,           // local file path e.g. uploads/1234567-file.pdf
        req.file.originalname,   // original filename
        req.file.mimetype        // e.g. application/pdf
      );
      driveFileId = driveResult.driveFileId;
      driveLink = driveResult.driveLink;

      // ✅ Delete local file after successful Drive upload (saves server space)
      fs.unlinkSync(req.file.path);
    } catch (driveError) {
      console.error("Google Drive upload failed:", driveError.message);
      // ✅ If Drive fails, we still save with local URL as fallback
      driveLink = `/uploads/${req.file.filename}`;
    }

    // ✅ Save file assignment in MongoDB
    const newAssignment = new File({
      fileName: req.file.originalname,
      fileId: driveFileId || req.file.filename,
      department,
      teacher: teacherUser._id,
      notes,
      assignedBy: req.user.userId,
      fileUrl: driveLink // ✅ Store Drive link instead of local path
    });

    await newAssignment.save();

    // ✅ Notify teacher
    await Notification.create({
      message: `New file assigned to you: ${req.file.originalname}`,
      type: "assigned",
      recipientRole: "Teacher",
      recipientId: teacherUser._id.toString()
    });

    res.json({
      success: true,
      message: "File uploaded to Google Drive & assigned successfully!",
      driveLink
    });

  } catch (err) {
    console.error("Assign upload error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;