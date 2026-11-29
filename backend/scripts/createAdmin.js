require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../src/models/User");

async function main() {
  const { MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!MONGODB_URI || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error("Set MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD in .env first.");
  }
  if (ADMIN_PASSWORD.length < 12) throw new Error("Use an admin password of at least 12 characters.");
  await mongoose.connect(MONGODB_URI);
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { name: ADMIN_NAME || "Top Rank Admin", passwordHash, role: "admin", isActive: true } },
    { upsert: true, new: true, runValidators: true }
  );
  console.log("Admin account ready:", user.email);
  await mongoose.disconnect();
}

main().catch(async err => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});