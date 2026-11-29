const express = require("express");
const Exam = require("../models/Exam");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const router = express.Router();

function publicExam(exam) {
  return {
    id: exam.id, title: exam.title, description: exam.description, type: exam.type,
    subjects: exam.subjects, durationMinutes: exam.durationMinutes, sections: exam.sections,
    instructions: exam.instructions, questionCount: exam.questions.length,
    createdAt: exam.createdAt
  };
}

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const filter = { isPublished: true };
    if (["full", "subject", "chapter"].includes(req.query.type)) filter.type = req.query.type;
    const exams = await Exam.find(filter).sort({ createdAt: -1 });
    res.json({ exams: exams.map(publicExam) });
  } catch (err) { next(err); }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const exam = await Exam.findOne({ _id: req.params.id, isPublished: true });
    if (!exam) return res.status(404).json({ message: "Test not found." });
    res.json({ exam: publicExam(exam) });
  } catch (err) { next(err); }
});

// Admin-only authoring endpoints. Correct answers are never returned by public exam routes.
router.post("/", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const data = { ...req.body, createdBy: req.user._id, isPublished: false };
    const exam = await Exam.create(data);
    res.status(201).json({ exam: publicExam(exam) });
  } catch (err) { next(err); }
});

router.patch("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const allowed = ["title", "description", "type", "subjects", "durationMinutes", "sections", "instructions", "questions", "isPublished"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    const exam = await Exam.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!exam) return res.status(404).json({ message: "Test not found." });
    res.json({ exam: publicExam(exam) });
  } catch (err) { next(err); }
});

router.delete("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const exam = await Exam.findByIdAndDelete(req.params.id);
    if (!exam) return res.status(404).json({ message: "Test not found." });
    res.json({ message: "Test deleted." });
  } catch (err) { next(err); }
});

module.exports = router;