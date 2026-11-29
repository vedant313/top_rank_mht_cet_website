const mongoose = require("mongoose");

const attemptSchema = new mongoose.Schema({
  exam: { type: mongoose.Schema.Types.ObjectId, ref: "Exam", required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["in_progress", "submitted", "expired"], default: "in_progress" },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  submittedAt: { type: Date },
  sectionsSnapshot: [{
    key: String,
    title: String,
    durationMinutes: Number,
    subjects: [String]
  }],
  activeSectionIndex: { type: Number, default: 0 },
  sectionStartedAt: Date,
  sectionEndsAt: Date,
  questionSnapshot: [{
    questionId: mongoose.Schema.Types.ObjectId,
    subject: String,
    chapter: String,
    sectionKey: String,
    questionText: String,
    options: [{ id: String, text: String }],
    correctOptionId: String,
    explanation: String,
    marks: Number,
    negativeMarks: Number
  }],
  answers: { type: Map, of: String, default: {} },
  violations: [{
    type: { type: String, enum: ["tab_hidden", "window_blur", "fullscreen_exit"] },
    at: { type: Date, default: Date.now }
  }],
  result: {
    totalQuestions: Number,
    attempted: Number,
    correct: Number,
    incorrect: Number,
    unanswered: Number,
    score: Number,
    maximumMarks: Number,
    accuracy: Number,
    subjectBreakdown: mongoose.Schema.Types.Mixed
  }
}, { timestamps: true });

attemptSchema.index({ student: 1, createdAt: -1 });
module.exports = mongoose.model("Attempt", attemptSchema);