// models/user.js
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // ✅ NEW — human-readable sequential ID (1, 2, 3...)
    userId: {
      type: Number,
      unique: true,
      sparse: true   // allows null during creation before counter assigns it
    },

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

    role: {
      type: String,
      enum: {
        values: ["Admin", "HOD", "Teacher"],
        message: 'Role must be "Admin", "HOD" or "Teacher"'
      },
      required: [true, "Role is required"]
    },

    department: {
      type: String,
      required: [true, "Department is required"],
      trim: true
    },
// department field ke baad add karo:
departmentCode: {
  type: String,
  default: null
},
departmentLocation: {
  type: String,
  default: null
},

    phone: {
      type: String,
      match: [/^\+?\d{10,15}$/, "Please enter a valid phone number"]
    },

    isActive: {
      type: Boolean,
      default: true
    },

    profilePicture: {
      type: String,
      default: null
    },

    digitalSignature: {
      type: String,
      default: null
    },

    lastLogin: {
      type: Date
    }
  },
  { timestamps: true }
);

userSchema.index({ department: 1, role: 1 });

userSchema.methods.isFromDepartment = function (deptName) {
  return this.department.toString() === deptName.toString();
};

userSchema.methods.isHOD = function () {
  return this.role.toLowerCase() === "hod";
};

userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  return user;
};

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;