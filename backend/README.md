# Top Rank CET — Exam Engine API

Standalone Node.js/Express + MongoDB backend. It is added in a separate `backend/` folder so the existing static website remains intact.

## Requirements
- Node.js 20+
- MongoDB Atlas database
- A long random JWT secret (32+ characters)

## Run locally
1. Open a terminal in `backend/`.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in MongoDB, JWT and allowed frontend origins.
4. Run `npm run create-admin` once to create/update the admin account.
5. Run `npm run dev`.
6. Health check: `GET http://localhost:5000/api/health`.

Never commit `.env` or share the admin password.

## Main endpoints
All endpoints except health and student registration/login require a Bearer token where indicated.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /api/auth/register | Public | Create student account |
| POST | /api/auth/login | Public | Sign in |
| GET | /api/auth/me | Signed in | Current account |
| GET | /api/exams | Signed in | Published tests; optional `?type=full\|subject\|chapter` |
| GET | /api/exams/:id | Signed in | Test overview |
| POST | /api/exams | Admin | Create unpublished test |
| PATCH | /api/exams/:id | Admin | Edit/publish test |
| DELETE | /api/exams/:id | Admin | Delete test |
| POST | /api/attempts/start/:examId | Student | Start a timed attempt |
| GET | /api/attempts/:id | Student owner | Resume/get attempt |
| PUT | /api/attempts/:id/answer | Student owner | Save an answer |
| POST | /api/attempts/:id/violation | Student owner | Log a focus/fullscreen event |
| POST | /api/attempts/:id/submit | Student owner | Submit and calculate result |
| GET | /api/attempts | Student | Attempt history |

## Create an exam (admin)
Create an unpublished exam using `POST /api/exams`:

```json
{
  "title": "PCM Full Mock Test 01",
  "description": "Full-length MHT CET practice",
  "type": "full",
  "subjects": ["Physics", "Chemistry", "Mathematics"],
  "durationMinutes": 180,
  "sections": [
    { "key": "pc", "title": "Physics & Chemistry", "durationMinutes": 90, "subjects": ["Physics", "Chemistry"] },
    { "key": "math", "title": "Mathematics", "durationMinutes": 90, "subjects": ["Mathematics"] }
  ],
  "instructions": ["Choose one option for each question.", "Submit before leaving the test."],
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
    }
  ]
}
```

Then publish using `PATCH /api/exams/:id` with `{"isPublished":true}`. Add remaining questions using the same schema. Subject and chapter tests use `type: "subject"` or `"chapter"` and the relevant subject/question subset.

**Pattern note:** The section configuration is intentionally admin-editable. Verify the final 2027 MHT CET question counts, marks and timing against the latest CET Cell information before publishing a production full mock. The API currently applies the exam-wide duration timer; per-section countdown/locking is a separate frontend/backend enhancement.

## Security behaviour and limits
- Passwords are bcrypt-hashed; JWT authentication and admin role checks are enabled.
- Correct answers are not included in public exam or in-progress attempt responses.
- Server timestamps control the attempt expiry; refresh does not reset the timer.
- Answers are stored server-side and validated against the attempt snapshot.
- Tab-hidden, window-blur and fullscreen-exit events can be logged, but browser-based websites cannot guarantee lockdown or prevent a student from using another device. These events are monitoring signals, not automatic proof of cheating.
- The frontend should debounce answer saves, retry transient failures, show a clear submit confirmation, and allow a student to submit at any time.
- Do not store camera/microphone data. Any future proctoring must be optional, clearly disclosed and consent-based.
