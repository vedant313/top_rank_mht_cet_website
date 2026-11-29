const mongoose = require("mongoose");

const optionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  text: { type: String, required: true, trim: true }
}, { _id: false });

const questionSchema = new mongoose.Schema({
  subject: { type: String, enum: ["Physics", "Chemistry", "Mathematics"], required: true },
  chapter: { type: String, required: true, trim: true },
  sectionKey: { type: String, required: true, trim: true },
  questionText: { type: String, required: true },
  options: { type: [optionSchema], validate: v => v.length >= 2 && v.length <= 6 },
  correctOptionId: { type: String, required: true, select: false },
  explanation: { type: String, default: "" },
  marks: { type: Number, default: 1, min: 0 },
  negativeMarks: { type: Number, default: 0, min: 0 }
}, { _id: true });

const examSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, default: "" },
  type: { type: String, enum: ["full", "subject", "chapter"], required: true },
  subjects: [{ type: String, enum: ["Physics", "Chemistry", "Mathematics"] }],
  durationMinutes: { type: Number, required: true, min: 1, max: 360 },
  // Flexible sections allow the admin to match the currently published CET Cell pattern.
  sections: [{
    key: { type: String, required: true },
    title: { type: String, required: true },
    durationMinutes: { type: Number, min: 1 },
    subjects: [{ type: String, enum: ["Physics", "Chemistry", "Mathematics"] }]
  }],
  instructions: [{ type: String }],
  questions: { type: [questionSchema], default: [] },
  isPublished: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

examSchema.index({ isPublished: 1, type: 1, createdAt: -1 });
module.exports = mongoose.model("Exam", examSchema);