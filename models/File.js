// models/File.js
import mongoose from "mongoose";

const versionSchema = new mongoose.Schema({
  versionNumber: { type: Number, required: true },
  fileUrl:       { type: String, required: true },
  fileId:        { type: String, required: true },
  comment:       { type: String, default: null },
  uploadedBy:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  uploadedAt:    { type: Date, default: Date.now }
});

const fileSchema = new mongoose.Schema(
  {
    // ✅ NEW — human-readable sequential ID (1, 2, 3...)
    fileSeqId: {
      type: Number,
      unique: true,
      sparse: true
    },

    fileName:   { type: String, required: true },
    fileId:     { type: String, required: true },  // Google Drive file ID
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

    fileUrl:         { type: String, required: true },
    status:          { type: String, enum: ["pending", "approved", "rejected", "revised"], default: "pending" },
    reviewedAt:      { type: Date,   default: null },
    rejectionReason: { type: String, default: null },
    signatureUrl:    { type: String, default: null },
    signedFileUrl:   { type: String, default: null },
    signedFileId:    { type: String, default: null },
    versions:        [versionSchema],
    revisedFileUrl:  { type: String, default: null },
    revisedFileId:   { type: String, default: null },
    hodReply:        { type: String, default: null },
    hodRepliedAt:    { type: Date,   default: null }
  },
  { timestamps: true }
);

const File = mongoose.models.File || mongoose.model("File", fileSchema);
export default File;