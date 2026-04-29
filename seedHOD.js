// seedHOD.js
// ✅ Run this ONCE to create your HOD account
// Command: node seedHOD.js

import mongoose from "mongoose";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import User from "./models/user.js";

dotenv.config();

const createHOD = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ MongoDB connected");

    // ✅ Check if HOD already exists
    const existing = await User.findOne({ email: "hod@eroute.com" });
    if (existing) {
      console.log("⚠️  HOD already exists! Email: hod@eroute.com");
      process.exit(0);
    }

    // ✅ Hash password
    const hashedPassword = await bcrypt.hash("Hod@1234", 10);

    // ✅ Create HOD
    const hod = new User({
      name: "HOD Admin",
      email: "hod@eroute.com",
      password: hashedPassword,
      role: "HOD",
      department: "Computer Science",
      isActive: true
    });

    await hod.save();

    console.log("✅ HOD account created successfully!");
    console.log("📧 Email:    hod@eroute.com");
    console.log("🔑 Password: Hod@1234");
    console.log("⚠️  Please change the password after first login!");

    process.exit(0);
  } catch (err) {
    console.error("❌ Error creating HOD:", err.message);
    process.exit(1);
  }
};

createHOD();
