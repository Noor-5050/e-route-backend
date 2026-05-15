// utils/migrateIds.js
// ─────────────────────────────────────────────
// Run ONCE to assign sequential IDs to existing records
// Command: node utils/migrateIds.js
// ─────────────────────────────────────────────
import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/user.js";
import File from "../models/File.js";
import Counter from "../models/Counter.js";

dotenv.config();

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("✅ Connected to MongoDB");

  // ── Migrate Users ──────────────────────────
  const users = await User.find({ userId: { $exists: false } }).sort({ createdAt: 1 });
  console.log(`Found ${users.length} users without userId`);

  let userCounter = 0;
  for (const user of users) {
    userCounter++;
    user.userId = userCounter;
    await user.save();
    console.log(`  User #${userCounter}: ${user.name} (${user.email})`);
  }

  // Set counter to highest assigned value
  if (userCounter > 0) {
    await Counter.findOneAndUpdate(
      { name: "user" },
      { value: userCounter },
      { upsert: true }
    );
    console.log(`✅ User counter set to ${userCounter}`);
  }

  // ── Migrate Files ──────────────────────────
  const files = await File.find({ fileSeqId: { $exists: false } }).sort({ createdAt: 1 });
  console.log(`Found ${files.length} files without fileSeqId`);

  let fileCounter = 0;
  for (const file of files) {
    fileCounter++;
    file.fileSeqId = fileCounter;
    await file.save();
    console.log(`  File #${fileCounter}: ${file.fileName}`);
  }

  if (fileCounter > 0) {
    await Counter.findOneAndUpdate(
      { name: "file" },
      { value: fileCounter },
      { upsert: true }
    );
    console.log(`✅ File counter set to ${fileCounter}`);
  }

  console.log("\n✅ Migration complete!");
  console.log(`   Users migrated: ${userCounter}`);
  console.log(`   Files migrated: ${fileCounter}`);
  await mongoose.disconnect();
}

migrate().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});