const express = require("express");
const Attempt = require("../models/Attempt");
const Exam = require("../models/Exam");
const { requireAuth } = require("../middleware/auth");
const router = express.Router();

function clientAttempt(attempt) {
  const current = attempt.sectionsSnapshot[attempt.activeSectionIndex] || null;
  const currentQuestions = attempt.questionSnapshot.filter(q => !current || q.sectionKey === current.key);
  return {
    id: attempt.id, examId: attempt.exam, status: attempt.status,
    startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, submittedAt: attempt.submittedAt,
    sections: attempt.sectionsSnapshot,
    activeSectionIndex: attempt.activeSectionIndex,
    activeSection: current,
    sectionStartedAt: attempt.sectionStartedAt,
    sectionEndsAt: attempt.sectionEndsAt,
    questions: currentQuestions.map(q => ({
      id: q.questionId.toString(), subject: q.subject, chapter: q.chapter,
      sectionKey: q.sectionKey, questionText: q.questionText, options: q.options,
      marks: q.marks, negativeMarks: q.negativeMarks
    })),
    answers: Object.fromEntries(attempt.answers || []),
    violations: attempt.violations, result: attempt.result
  };
}

async function finalize(attempt, status = "submitted") {
  const answers = attempt.answers || new Map();
  let attempted = 0, correct = 0, incorrect = 0, score = 0, maximumMarks = 0;
  const subjectBreakdown = {};
  for (const q of attempt.questionSnapshot) {
    const answer = answers.get(q.questionId.toString());
    maximumMarks += Number(q.marks || 0);
    const subject = q.subject;
    if (!subjectBreakdown[subject]) subjectBreakdown[subject] = { total: 0, attempted: 0, correct: 0, incorrect: 0, score: 0 };
    subjectBreakdown[subject].total++;
    if (answer) {
      attempted++;
      subjectBreakdown[subject].attempted++;
      if (answer === q.correctOptionId) {
        correct++; score += Number(q.marks || 0);
        subjectBreakdown[subject].correct++; subjectBreakdown[subject].score += Number(q.marks || 0);
      } else {
        incorrect++; score -= Number(q.negativeMarks || 0);
        subjectBreakdown[subject].incorrect++; subjectBreakdown[subject].score -= Number(q.negativeMarks || 0);
      }
    }
  }
  const totalQuestions = attempt.questionSnapshot.length;
  attempt.result = {
    totalQuestions, attempted, correct, incorrect, unanswered: totalQuestions - attempted,
    score: Math.round(score * 100) / 100, maximumMarks,
    accuracy: attempted ? Math.round((correct / attempted) * 10000) / 100 : 0,
    subjectBreakdown
  };
  attempt.status = status;
  attempt.submittedAt = new Date();
  await attempt.save();
  return attempt;
}

// Advance expired groups using server time. A student cannot reopen a completed group.
async function advanceSections(attempt) {
  if (attempt.status !== "in_progress") return attempt;
  const now = Date.now();
  if (now >= attempt.expiresAt.getTime()) return finalize(attempt, "expired");

  while (attempt.activeSectionIndex < attempt.sectionsSnapshot.length - 1 &&
         attempt.sectionEndsAt && now >= attempt.sectionEndsAt.getTime()) {
    const nextIndex = attempt.activeSectionIndex + 1;
    const nextSection = attempt.sectionsSnapshot[nextIndex];
    const nextStart = new Date(attempt.sectionEndsAt);
    attempt.activeSectionIndex = nextIndex;
    attempt.sectionStartedAt = nextStart;
    attempt.sectionEndsAt = new Date(nextStart.getTime() + nextSection.durationMinutes * 60000);
    await attempt.save();
  }

  if (attempt.sectionEndsAt && now >= attempt.sectionEndsAt.getTime()) {
    return finalize(attempt, "expired");
  }
  return attempt;
}

router.post("/start/:examId", requireAuth, async (req, res, next) => {
  try {
    const exam = await Exam.findOne({ _id: req.params.examId, isPublished: true }).select("+questions.correctOptionId");
    if (!exam) return res.status(404).json({ message: "Test not found." });
    if (!exam.questions.length) return res.status(400).json({ message: "This test has no questions yet." });

    const sections = exam.sections.length ? exam.sections.map(s => ({
      key: s.key, title: s.title, durationMinutes: s.durationMinutes, subjects: s.subjects
    })) : [{ key: "main", title: "Main test", durationMinutes: exam.durationMinutes, subjects: exam.subjects }];
    if (sections.some(s => !s.durationMinutes || s.durationMinutes < 1)) {
      return res.status(400).json({ message: "Every exam section must have a valid duration." });
    }
    const sectionTotal = sections.reduce((sum, s) => sum + s.durationMinutes, 0);
    if (sectionTotal !== exam.durationMinutes) {
      return res.status(400).json({ message: "Section durations must add up to the total exam duration." });
    }
    if (exam.questions.some(q => !sections.some(s => s.key === q.sectionKey))) {
      return res.status(400).json({ message: "Every question must belong to a configured section." });
    }

    const startedAt = new Date();
    const sectionEndsAt = new Date(startedAt.getTime() + sections[0].durationMinutes * 60000);
    const expiresAt = new Date(startedAt.getTime() + sectionTotal * 60000);
    const questionSnapshot = exam.questions.map(q => ({
      questionId: q._id, subject: q.subject, chapter: q.chapter, sectionKey: q.sectionKey,
      questionText: q.questionText, options: q.options, correctOptionId: q.correctOptionId,
      explanation: q.explanation, marks: q.marks, negativeMarks: q.negativeMarks
    }));
    const attempt = await Attempt.create({
      exam: exam._id, student: req.user._id, startedAt, expiresAt,
      sectionsSnapshot: sections, activeSectionIndex: 0,
      sectionStartedAt: startedAt, sectionEndsAt, questionSnapshot
    });
    res.status(201).json({ attempt: clientAttempt(attempt), serverTime: new Date() });
  } catch (err) { next(err); }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    let attempt = await Attempt.findOne({ _id: req.params.id, student: req.user._id });
    if (!attempt) return res.status(404).json({ message: "Attempt not found." });
    attempt = await advanceSections(attempt);
    res.json({ attempt: clientAttempt(attempt), serverTime: new Date() });
  } catch (err) { next(err); }
});

router.put("/:id/answer", requireAuth, async (req, res, next) => {
  try {
    const { questionId, optionId } = req.body || {};
    if (typeof questionId !== "string" || typeof optionId !== "string") {
      return res.status(400).json({ message: "questionId and optionId are required." });
    }
    let attempt = await Attempt.findOne({ _id: req.params.id, student: req.user._id });
    if (!attempt) return res.status(404).json({ message: "Attempt not found." });
    attempt = await advanceSections(attempt);
    if (attempt.status !== "in_progress") return res.status(409).json({ message: "This test is no longer active." });

    const question = attempt.questionSnapshot.find(q => q.questionId.toString() === questionId);
    const activeKey = attempt.sectionsSnapshot[attempt.activeSectionIndex]?.key;
    if (!question || question.sectionKey !== activeKey || !question.options.some(o => o.id === optionId)) {
      return res.status(400).json({ message: "This question is not available in the active section." });
    }
    attempt.answers.set(questionId, optionId);
    await attempt.save();
    res.json({ saved: true, serverTime: new Date(), sectionEndsAt: attempt.sectionEndsAt });
  } catch (err) { next(err); }
});

router.post("/:id/violation", requireAuth, async (req, res, next) => {
  try {
    const { type } = req.body || {};
    if (!["tab_hidden", "window_blur", "fullscreen_exit"].includes(type)) {
      return res.status(400).json({ message: "Unsupported event type." });
    }
    let attempt = await Attempt.findOne({ _id: req.params.id, student: req.user._id });
    if (!attempt) return res.status(404).json({ message: "Attempt not found." });
    attempt = await advanceSections(attempt);
    if (attempt.status !== "in_progress") return res.status(409).json({ message: "This test is no longer active." });
    if (attempt.violations.length < 200) {
      attempt.violations.push({ type, at: new Date() });
      await attempt.save();
    }
    res.status(202).json({ recorded: true });
  } catch (err) { next(err); }
});

router.post("/:id/submit", requireAuth, async (req, res, next) => {
  try {
    let attempt = await Attempt.findOne({ _id: req.params.id, student: req.user._id });
    if (!attempt) return res.status(404).json({ message: "Attempt not found." });
    attempt = await advanceSections(attempt);
    if (attempt.status === "in_progress") attempt = await finalize(attempt, "submitted");
    res.json({ attempt: clientAttempt(attempt) });
  } catch (err) { next(err); }
});

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const attempts = await Attempt.find({ student: req.user._id }).sort({ createdAt: -1 }).limit(50);
    res.json({ attempts: attempts.map(a => ({
      id: a.id, exam: a.exam, status: a.status, startedAt: a.startedAt,
      submittedAt: a.submittedAt, result: a.result
    })) });
  } catch (err) { next(err); }
});

module.exports = router;