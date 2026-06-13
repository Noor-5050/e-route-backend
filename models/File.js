// models/File.js
import mongoose from "mongoose";

// ✅ Version sub-schema — each re-upload by teacher creates one entry
const versionSchema = new mongoose.Schema({
  versionNumber: { type: Number, required: true },
  fileUrl:       { type: String, required: true },  // Google Drive link of this version
  fileId:        { type: String, required: true },  // Drive file ID
  comment:       { type: String, default: null },   // teacher's comment with this version
  uploadedBy:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  uploadedAt:    { type: Date, default: Date.now }
});

const fileSchema = new mongoose.Schema(
  {
    fileName:   { type: String, required: true },
    fileId:     { type: String, required: true },
    department: { type: String, required: true },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    notes: { type: String },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    fileUrl: { type: String, required: true },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "revised"],
      default: "pending"
    },

    reviewedAt:      { type: Date,   default: null },
    rejectionReason: { type: String, default: null },

    // ✅ FEATURE 1 — Digital Signature
    // Stored as base64 data URL (saved when teacher uploads signature)
    signatureUrl: { type: String, default: null },

    // URL of the signed PDF (after signature is stamped on approval)
    signedFileUrl: { type: String, default: null },
    signedFileId:  { type: String, default: null },

    // ✅ FEATURE 2 — Revised file versions
    // Each time teacher re-uploads an edited PDF, a new version is pushed here
    versions: [versionSchema],

    // Latest revised file URL (most recent re-upload)
    revisedFileUrl: { type: String, default: null },
    revisedFileId:  { type: String, default: null },

    // HOD's reply message to teacher's revised submission
    hodReply:      { type: String, default: null },
    hodRepliedAt:  { type: Date,   default: null }
  },
  { timestamps: true }
);

const File = mongoose.models.File || mongoose.model("File", fileSchema);
export default File;