// models/user.js
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"]
    },
    email: {
      type: String,
      unique: true,
      required: [true, "Email is required"],
      lowercase: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        "Please enter a valid email"
      ]
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"]
    },

    // ✅ FIXED — only uppercase values, normalized everywhere
    // middleware/auth.js hodOnly check uses .toLowerCase() so this is safe
    role: {
      type: String,
      enum: {
        values: ["HOD", "Teacher"],
        message: 'Role must be either "HOD" or "Teacher"'
      },
      required: [true, "Role is required"]
    },

    department: {
      type: String,
      required: [true, "Department is required"],
      trim: true
    },

    phone: {
      type: String,
      match: [/^\+?\d{10,15}$/, "Please enter a valid phone number"]
    },

    isActive: {
      type: Boolean,
      default: true
    },

    // ✅ profilePicture — base64 or URL, saved from profile page
    profilePicture: {
      type: String,
      default: null
    },

    // ✅ digitalSignature — base64 image, stamped on PDFs on approval
    digitalSignature: {
      type: String,
      default: null
    },

    lastLogin: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// ✅ KEPT  — useful for loading teachers by department in assign dropdown
userSchema.index({ department: 1, role: 1 });

// ✅ REMOVED dangerous unique index:
// userSchema.index({ name: 1, department: 1 }, { unique: true });
// Reason: two teachers with the same name in the same department would be
// permanently blocked from signing up — a real-world problem in a college.

userSchema.methods.isFromDepartment = function (deptName) {
  return this.department.toString() === deptName.toString();
};

userSchema.methods.isHOD = function () {
  return this.role.toLowerCase() === "hod";
};

userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  // ✅ Do NOT delete digitalSignature here — profile page needs it to show saved signature
  return user;
};

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;