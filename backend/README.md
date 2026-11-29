# Top Rank CET — Exam Engine API

Standalone Node.js/Express + MongoDB backend. It is added in a separate `backend/` folder so the existing static website remains intact.

## Requirements and setup
- Node.js 20+
- MongoDB Atlas database
- A random JWT secret with at least 32 characters

1. Open a terminal in `backend/`.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in MongoDB, JWT and allowed frontend origins.
4. Run `npm run create-admin` once to create/update the admin account.
5. Run `npm run dev`.
6. Health check: `GET http://localhost:5000/api/health`.

Never commit `.env` or share the admin password.

## Confirmed MHT CET 2027 PCM structure
Based on the CET Cell's 2027 syllabus and marking-scheme PDF:
- Mathematics: 50 MCQs (10 Std. XI + 40 Std. XII), 2 marks each, 90 minutes.
- Physics: 50 MCQs (10 Std. XI + 40 Std. XII), 1 mark each.
- Chemistry: 50 MCQs (10 Std. XI + 40 Std. XII), 1 mark each.
- Physics and Chemistry together: 100 questions, 100 marks, 90-minute group.
- Mathematics: 50 questions, 100 marks, 90-minute group.
- Total PCM: 150 questions, 200 marks, 180 minutes.
- No negative marking; syllabus weightage is approximately 20% Std. XI and 80% Std. XII.

Official reference: https://cetcell.mahacet.org/wp-content/uploads/2026/11/Cet_2027_28.pdf
The exam engine enforces group timers using server time. Admins should confirm the final candidate-facing group order and any later brochure updates before publishing the public mock.

## Main endpoints
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /api/auth/register | Public | Create student account |
| POST | /api/auth/login | Public | Sign in |
| GET | /api/auth/me | Signed in | Current account |
| GET | /api/exams | Signed in | Published tests; optional `?type=full|subject|chapter` |
| GET | /api/exams/:id | Signed in | Test overview |
| POST | /api/exams | Admin | Create unpublished test |
| PATCH | /api/exams/:id | Admin | Edit/publish test |
| DELETE | /api/exams/:id | Admin | Delete test |
| POST | /api/attempts/start/:examId | Student | Start a timed attempt |
| GET | /api/attempts/:id | Student owner | Resume attempt/current group |
| PUT | /api/attempts/:id/answer | Student owner | Save an answer in the active group |
| POST | /api/attempts/:id/violation | Student owner | Log a focus/fullscreen event |
| POST | /api/attempts/:id/submit | Student owner | Submit and calculate result |
| GET | /api/attempts | Student | Attempt history |

## Create an exam (admin)
Use `POST /api/exams` with a Bearer admin token. Full PCM mock configuration:

```json
{
  "title": "MHT CET 2027 PCM Full Mock 01",
  "description": "Full-length practice test",
  "type": "full",
  "subjects": ["Physics", "Chemistry", "Mathematics"],
  "durationMinutes": 180,
  "sections": [
    { "key": "pc", "title": "Physics & Chemistry", "durationMinutes": 90, "subjects": ["Physics", "Chemistry"] },
    { "key": "math", "title": "Mathematics", "durationMinutes": 90, "subjects": ["Mathematics"] }
  ],
  "instructions": ["Choose one option for each question.", "Each group is timed separately.", "Answers in a completed group cannot be changed."],
  "questions": [
    {
      "subject": "Physics",
      "chapter": "Units and Measurements",
      "sectionKey": "pc",
      "questionText": "Which is the SI unit of force?",
      "options": [
        { "id": "A", "text": "Newton" },
        { "id": "B", "text": "Joule" },
        { "id": "C", "text": "Watt" },
        { "id": "D", "text": "Pascal" }
      ],
      "correctOptionId": "A",
      "explanation": "Force is measured in newtons.",
      "marks": 1,
      "negativeMarks": 0
    },
    {
      "subject": "Mathematics",
      "chapter": "Trigonometry",
      "sectionKey": "math",
      "questionText": "Sample question text",
      "options": [
        { "id": "A", "text": "Option A" },
        { "id": "B", "text": "Option B" },
        { "id": "C", "text": "Option C" },
        { "id": "D", "text": "Option D" }
      ],
      "correctOptionId": "B",
      "explanation": "",
      "marks": 2,
      "negativeMarks": 0
    }
  ]
}
```

The example contains only two illustrative questions; add the complete question bank before publishing. A full mock should contain 50 Physics, 50 Chemistry and 50 Mathematics questions. Then publish using `PATCH /api/exams/:id` with `{"isPublished":true}`. Subject and chapter tests use `type: "subject"` or `"chapter"`, with their own duration and one or more configured sections.

## Security behaviour and limits
- Passwords are bcrypt-hashed; JWT authentication and admin role checks are enabled.
- Correct answers are not included in public exam or in-progress attempt responses.
- The server controls total and per-group deadlines. When a group expires, it is locked and the next configured group becomes active. Refresh does not reset timers.
- Answers are saved server-side and validated against the active group.
- Tab-hidden, window-blur and fullscreen-exit events can be logged, but a website cannot guarantee device lockdown or prevent use of another device. These events are monitoring signals, not automatic proof of cheating.
- Frontend should debounce answer saves, retry transient failures, show a clear submit confirmation and allow the student to submit at any time.
- No camera/microphone recording is included. Any future proctoring must be optional, clearly disclosed and consent-based.
