// routes/files.js
import express         from "express";
import multer          from "multer";
import fs              from "fs";
import path            from "path";
import axios           from "axios";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { google }      from "googleapis";
import File            from "../models/File.js";
import Notification    from "../models/Notification.js";
import User            from "../models/user.js";
import { protect, hodOnly } from "../middleware/auth.js";

const router = express.Router();

// ─────────────────────────────────────────────
// ✅ Google Drive helper
// ─────────────────────────────────────────────
function getDriveClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key:  process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n")
    },
    scopes: ["https://www.googleapis.com/auth/drive"]
  });
  return google.drive({ version: "v3", auth });
}

async function uploadToDrive(filePath, fileName, mimeType = "application/pdf") {
  const drive    = getDriveClient();
  const response = await drive.files.create({
    requestBody: {
      name:    fileName,
      parents: [process.env.GOOGLE_DRIVE_FOLDER_ID]
    },
    media: {
      mimeType,
      body: fs.createReadStream(filePath)
    },
    fields: "id, webViewLink"
  });

  await drive.permissions.create({
    fileId:      response.data.id,
    requestBody: { role: "reader", type: "anyone" }
  });

  return { driveFileId: response.data.id, webViewLink: response.data.webViewLink };
}

// ─────────────────────────────────────────────
// ✅ Multer — PDF/DOC/DOCX + images for signature
// ─────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename:    (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"];
    const ext = path.extname(file.originalname).toLowerCase();
    allowed.includes(ext) ? cb(null, true) : cb(new Error("File type not allowed"));
  }
});

// ─────────────────────────────────────────────
// ✅ HOD: Assign file to a teacher
// POST /api/files/upload
// ─────────────────────────────────────────────
router.post("/upload", protect, hodOnly, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });

    const { department, teacherId, notes } = req.body;

    const teacherUser = await User.findOne({
      _id:        teacherId,
      department,
      role:       { $in: ["Teacher", "teacher"] }
    });

    if (!teacherUser) {
      return res.status(404).json({ success: false, error: "Teacher not found in this department" });
    }

    const newFile = new File({
      fileName:   req.file.originalname,
      fileId:     req.file.filename,
      department,
      teacher:    teacherUser._id,
      notes,
      assignedBy: req.user.userId,
      fileUrl:    `/uploads/${req.file.filename}`
    });

    await newFile.save();

    await Notification.create({
      message:       `📂 New file assigned to you: "${req.file.originalname}"`,
      type:          "assigned",
      recipientRole: "Teacher",
      recipientId:   teacherUser._id.toString()
    });

    res.json({ success: true, message: "File assigned successfully!", file: newFile });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ TEACHER: Save digital signature (base64)
// POST /api/files/signature
// Body: { signatureData } — base64 data URL
// ─────────────────────────────────────────────
router.post("/signature", protect, async (req, res) => {
  try {
    const { signatureData } = req.body;

    if (!signatureData) {
      return res.status(400).json({ success: false, message: "No signature data provided" });
    }

    // ✅ FIXED — correct field name: digitalSignature (not signatureData)
    await User.findByIdAndUpdate(req.user.userId, { digitalSignature: signatureData });

    res.json({ success: true, message: "Signature saved successfully!" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ TEACHER: Get files assigned to me
// GET /api/files/assigned
// ─────────────────────────────────────────────
router.get("/assigned", protect, async (req, res) => {
  try {
    const files = await File.find({ teacher: req.user.userId }).sort({ createdAt: -1 });
    res.json({ success: true, files });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ HOD: Get ALL files (track page)
// GET /api/files
// ─────────────────────────────────────────────
router.get("/", protect, hodOnly, async (req, res) => {
  try {
    console.log("HOD _id from token:", req.user.userId);
    const anyFile = await File.findOne();
    console.log("DB file assignedBy field:", anyFile?.assignedBy, typeof anyFile?.assignedBy);
    const files = await File.find({ assignedBy: req.user.userId })
      .populate("teacher",    "name email department")
      .populate("assignedBy", "name")
      .sort({ createdAt: -1 });

    res.json({ success: true, files });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ TEACHER: Approve file — stamps signature onto PDF
// POST /api/files/:id/approve
// ─────────────────────────────────────────────
router.post("/:id/approve", protect, async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ success: false, message: "File not found" });

    if (file.teacher.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    // ✅ Use .lean() to get a plain JS object — bypasses toJSON()
    // so digitalSignature is NOT stripped (we need it to stamp the PDF)
    const teacher = await User.findById(req.user.userId).lean();

    let signedUrl  = file.fileUrl;
    let signedId   = file.fileId;
    let stampedMsg = "";

    const isPDF       = file.fileName.toLowerCase().endsWith(".pdf");
    // ✅ FIXED — correct field name: digitalSignature
    const hasSignature = !!teacher?.digitalSignature;

    if (hasSignature && isPDF) {
      try {
        // Step 1 — Download original PDF bytes
        const pdfResponse = await axios.get(
          `http://localhost:${process.env.PORT || 5000}${file.fileUrl}`,
          { responseType: "arraybuffer" }
        );

        // Step 2 — Load with pdf-lib
        const pdfDoc   = await PDFDocument.load(pdfResponse.data);
        const pages    = pdfDoc.getPages();
        const lastPage = pages[pages.length - 1];
        const { width, height } = lastPage.getSize();

        // Step 3 — Embed signature image
        // ✅ FIXED — correct field: teacher.digitalSignature
        const base64Data  = teacher.digitalSignature.split(",")[1];
        const imageBuffer = Buffer.from(base64Data, "base64");

        let sigImage;
        // ✅ FIXED — correct field for type check
        if (teacher.digitalSignature.includes("image/png")) {
          sigImage = await pdfDoc.embedPng(imageBuffer);
        } else {
          sigImage = await pdfDoc.embedJpg(imageBuffer);
        }

        // Step 4 — Draw signature bottom-right of last page
        const sigWidth  = 150;
        const sigHeight = 55;
        lastPage.drawImage(sigImage, {
          x:       width - sigWidth - 30,
          y:       40,
          width:   sigWidth,
          height:  sigHeight,
          opacity: 0.92
        });

        // Step 5 — Add approval text below signature
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        lastPage.drawText(
          `Approved: ${teacher.name}  |  ${new Date().toLocaleDateString("en-PK")}`,
          {
            x:     width - 280,
            y:     24,
            size:  8.5,
            font,
            color: rgb(0.15, 0.15, 0.15)
          }
        );

        // Step 6 — Save signed PDF locally
        const signedBytes    = await pdfDoc.save();
        const signedFileName = `signed-${Date.now()}-${file.fileName}`;
        const signedFilePath = path.join("uploads", signedFileName);
        fs.writeFileSync(signedFilePath, signedBytes);

        // Step 7 — Upload to Google Drive
        try {
          const { driveFileId, webViewLink } = await uploadToDrive(signedFilePath, signedFileName);
          signedUrl  = webViewLink;
          signedId   = driveFileId;
          stampedMsg = " Signature stamped and saved to Drive.";
          fs.unlinkSync(signedFilePath); // clean up local copy
        } catch (driveErr) {
          console.error("Drive re-upload failed:", driveErr.message);
          signedUrl  = `/uploads/${signedFileName}`;
          signedId   = signedFileName;
          stampedMsg = " Signature stamped (saved locally).";
        }

      } catch (stampErr) {
        console.error("PDF stamp error:", stampErr.message);
        stampedMsg = " (Stamp failed — approved without signature)";
      }

    } else if (!hasSignature) {
      stampedMsg = " (No signature saved — approved without stamp)";
    } else if (!isPDF) {
      stampedMsg = " (Non-PDF file — approved without stamp)";
    }

    // ✅ Save approval to DB
    file.status        = "approved";
    file.reviewedAt    = new Date();
    file.signedFileUrl = signedUrl;
    file.signedFileId  = signedId;
    await file.save();

    await Notification.create({
      message:       `✅ File "${file.fileName}" approved by ${teacher.name}.${stampedMsg}`,
      type:          "approved",
      recipientRole: "HOD",
      recipientId:   file.assignedBy.toString()
    });

    res.json({
      success:       true,
      message:       `File approved!${stampedMsg}`,
      signedFileUrl: signedUrl
    });

  } catch (error) {
    console.error("Approve error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ TEACHER: Reject file
// POST /api/files/:id/reject
// Body: { reason }
// ─────────────────────────────────────────────
router.post("/:id/reject", protect, async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ success: false, message: "File not found" });

    if (file.teacher.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    const { reason }     = req.body;
    file.status          = "rejected";
    file.reviewedAt      = new Date();
    file.rejectionReason = reason || null;
    await file.save();

    const teacher = await User.findById(req.user.userId);

    await Notification.create({
      message:       `❌ File "${file.fileName}" rejected by ${teacher?.name || "Teacher"}.${reason ? ` Reason: "${reason}"` : ""}`,
      type:          "rejected",
      recipientRole: "HOD",
      recipientId:   file.assignedBy.toString()
    });

    res.json({ success: true, message: "File rejected." });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ TEACHER: Submit revised PDF + comment
// POST /api/files/:id/revise
// Form: file (.pdf) + comment (string)
// ─────────────────────────────────────────────
router.post("/:id/revise", protect, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });

    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ success: false, message: "File not found" });

    if (file.teacher.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    const { comment, signatureData } = req.body;

    // Use .lean() so digitalSignature field is not stripped by toJSON()
    const teacher    = await User.findById(req.user.userId).lean();
    const versionNum = file.versions.length + 1;

    // ─────────────────────────────────────────────
    // STEP 1: Stamp digital signature onto the revised PDF
    // ─────────────────────────────────────────────
    const localFilePath   = path.join("uploads", req.file.filename);
    const isPDF           = req.file.originalname.toLowerCase().endsWith(".pdf");

    // Prefer signature sent from frontend; fall back to one saved in DB
    const sigToUse        = signatureData || teacher?.digitalSignature;
    let   stampedFilePath = localFilePath; // default: use file as-is
    let   stampNote       = "";

    if (isPDF && sigToUse) {
      try {
        // Read the uploaded revised PDF bytes
        const pdfBytes = fs.readFileSync(localFilePath);
        const pdfDoc   = await PDFDocument.load(pdfBytes);
        const pages    = pdfDoc.getPages();
        const lastPage = pages[pages.length - 1];
        const { width, height } = lastPage.getSize();

        // Embed the signature image (PNG or JPG)
        const base64Data  = sigToUse.split(",")[1];
        const imageBuffer = Buffer.from(base64Data, "base64");

        let sigImage;
        if (sigToUse.includes("image/png")) {
          sigImage = await pdfDoc.embedPng(imageBuffer);
        } else {
          sigImage = await pdfDoc.embedJpg(imageBuffer);
        }

        // Draw signature bottom-right corner of last page
        const sigWidth  = 150;
        const sigHeight = 55;
        lastPage.drawImage(sigImage, {
          x:       width - sigWidth - 30,
          y:       40,
          width:   sigWidth,
          height:  sigHeight,
          opacity: 0.92
        });

        // Add teacher name + date text below signature
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        lastPage.drawText(
          `Revised by: ${teacher.name}  |  v${versionNum}  |  ${new Date().toLocaleDateString("en-PK")}`,
          {
            x:     width - 310,
            y:     24,
            size:  8.5,
            font,
            color: rgb(0.15, 0.15, 0.15)
          }
        );

        // Save the stamped PDF as a new local file
        const stampedBytes    = await pdfDoc.save();
        const stampedFileName = `signed-revised-v${versionNum}-${Date.now()}-${req.file.originalname}`;
        stampedFilePath       = path.join("uploads", stampedFileName);
        fs.writeFileSync(stampedFilePath, stampedBytes);

        // Clean up the original unstamped upload
        fs.unlinkSync(localFilePath);

        stampNote = " (digitally signed)";
        console.log("✅ Signature stamped on revised PDF");

      } catch (stampErr) {
        console.error("⚠️ Stamp failed, uploading without signature:", stampErr.message);
        stampedFilePath = localFilePath; // fall back to unsigned file
        stampNote       = " (stamp failed)";
      }
    } else if (!isPDF) {
      stampNote = " (non-PDF, no signature stamped)";
    } else {
      stampNote = " (no signature available)";
    }

    // ─────────────────────────────────────────────
    // STEP 2: Upload the stamped PDF to Google Drive
    // ─────────────────────────────────────────────
    const uploadFileName = path.basename(stampedFilePath);
    let revisedUrl       = `/uploads/${uploadFileName}`;
    let revisedId        = uploadFileName;

    try {
      const { driveFileId, webViewLink } = await uploadToDrive(
        stampedFilePath,
        `revised-v${versionNum}-${req.file.originalname}`
      );
      revisedUrl = webViewLink;
      revisedId  = driveFileId;
      fs.unlinkSync(stampedFilePath); // clean up local stamped file
      console.log("✅ Revised signed PDF uploaded to Google Drive");
    } catch (driveErr) {
      console.error("Drive upload failed, keeping local:", driveErr.message);
      // Keep local file — revisedUrl already set to local path above
    }

    // ─────────────────────────────────────────────
    // STEP 3: Save version history + update file record
    // ─────────────────────────────────────────────
    file.versions.push({
      versionNumber: versionNum,
      fileUrl:       revisedUrl,
      fileId:        revisedId,
      comment:       comment || null,
      uploadedBy:    req.user.userId,
      uploadedAt:    new Date()
    });

    file.revisedFileUrl = revisedUrl;
    file.revisedFileId  = revisedId;
    file.status         = "revised";
    await file.save();

    // ─────────────────────────────────────────────
    // STEP 4: Notify HOD
    // ─────────────────────────────────────────────
    await Notification.create({
      message:       `📝 "${teacher?.name}" submitted revised version v${versionNum} of "${file.fileName}"${stampNote}.${comment ? ` Comment: "${comment}"` : ""}`,
      type:          "revised",
      recipientRole: "HOD",
      recipientId:   file.assignedBy.toString()
    });

    res.json({
      success:        true,
      message:        `Revised file (v${versionNum}) submitted${stampNote}!`,
      revisedFileUrl: revisedUrl,
      versionNumber:  versionNum
    });

  } catch (error) {
    console.error("Revise error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────
// ✅ HOD: Reply to teacher's revised file
// POST /api/files/:id/reply
// Body: { reply }
// ─────────────────────────────────────────────
router.post("/:id/reply", protect, hodOnly, async (req, res) => {
  try {
    const { reply } = req.body;
    if (!reply) return res.status(400).json({ success: false, message: "Reply message is required" });

    const file = await File.findById(req.params.id).populate("teacher", "name _id");
    if (!file) return res.status(404).json({ success: false, message: "File not found" });

    file.hodReply     = reply;
    file.hodRepliedAt = new Date();
    await file.save();

    await Notification.create({
      message:       `💬 HOD replied to your revised file "${file.fileName}": "${reply}"`,
      type:          "reply",
      recipientRole: "Teacher",
      recipientId:   file.teacher._id.toString()
    });

    res.json({ success: true, message: "Reply sent to teacher!" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;