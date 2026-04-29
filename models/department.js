// models/department.js
import mongoose from "mongoose";

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true }
  },
  { timestamps: true }
);

// ✅ In ESM, just export once
const Department = mongoose.models.Department || mongoose.model("Department", departmentSchema);

export default Department;