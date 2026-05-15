// models/department.js
import mongoose from "mongoose";

const departmentSchema = new mongoose.Schema(
  {
    // ✅ NEW — human-readable sequential ID (1, 2, 3...)
    deptSeqId: {
      type: Number,
      unique: true,
      sparse: true
    },

    name: { type: String, required: true, unique: true }
  },
  { timestamps: true }
);

const Department = mongoose.models.Department || mongoose.model("Department", departmentSchema);
export default Department;