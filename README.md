# AI Resume Analyzer · Resumate

Compare a résumé with a job description, inspect the text extracted from your file, and decide what to revise. The React app runs against a FastAPI backend. **Scoring works locally without an API key.** Optional Gemini coaching suggests edits without changing the score.

[Quick start](#quick-start) · [Scoring](#how-scoring-works) · [API](#api-reference) · [Privacy](#data-and-privacy) · [Testing](#testing)

![Resumate showing a 62 out of 100 role match and missing Docker and PostgreSQL skills](docs/analysis.png)

### Try the example

Upload [the sample résumé](examples/resume.txt) and paste [the sample job description](examples/job.txt) into **Match a job**. Select **Get my feedback**. The report should show **62/100**. The résumé mentions Python, FastAPI and SQL. It lacks Docker and PostgreSQL. If you have used either tool, describe what you built with it. Otherwise, treat the gap as a learning opportunity.

## Quick start

Tested with Python 3.12, Node.js 24 and npm 11. Use Python 3.11+ and Node.js 24. Start both terminals in the repository root.

### 1. Start the API

Windows PowerShell

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --reload
```

macOS or Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.app:app --reload
```

Check [health](http://127.0.0.1:8000/health) or use [Swagger UI](http://127.0.0.1:8000/docs) to try an endpoint.

### 2. Start the web app

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [Resumate](http://127.0.0.1:5173). No database setup is required. The API creates its SQLite file on startup.

## How scoring works

The score is a revision aid. Employers use different screening systems, and a score cannot predict whether you will get an interview.

| Mode | Inputs | Scoring |
| --- | --- | --- |
| Match a job | Résumé and job description | 45% keyword coverage, 35% recognized skill coverage, 20% measurable outcomes |
| General check | Résumé only | 35% structure and metrics, 40% skills and action verbs, 25% basic writing checks |

For the example, three of five keywords and three of five recognized skills match. Two measurable outcomes give 69 impact points. The rounded result is `0.45 × 60 + 0.35 × 60 + 0.20 × 69 = 61.8 → 62`.

- Targeted mode considers up to 40 frequent non-stopword terms. When no known skills appear in the job description, keyword coverage carries 80% of the score.
- Impact starts at 45 in targeted mode. Each recognized metric adds 12 points, capped at 100. Dates alone do not count.
- General mode checks headings, quantified outcomes, verbs and a few writing patterns. It does not proofread every sentence or inspect visual design.
- Matching uses a [fixed vocabulary and explicit rules](backend/analyzer.py). A mention of a skill does not prove proficiency. Synonyms and unusual headings can be missed.

## Architecture

```mermaid
flowchart TD
    UI["React + Vite"] --> API["FastAPI"]
    API --> Files["PDF, DOCX or UTF-8 text"]
    Files --> Rules["Local scoring and feedback"]
    Rules --> Report["JSON report"]
    Rules -->|Opt-in| AI["LangChain + Gemini"]
    AI --> Report
    Report -->|Save enabled| DB["SQLite history"]
    Report --> UI
```

| Location | Responsibility |
| --- | --- |
| [backend/app.py](backend/app.py) | API routes, validation and request handling |
| [backend/utils/file_loader.py](backend/utils/file_loader.py) | Text extraction with PyMuPDF and python-docx |
| [backend/analyzer.py](backend/analyzer.py) | Scoring, project bullet templates, skill mentions and buzzword checks |
| [backend/coaching.py](backend/coaching.py) | Optional model integration for résumé feedback and interview questions |
| [backend/database.py](backend/database.py) | SQLite storage and history queries |
| [frontend/src](frontend/src) | Upload form, reports, history and tools |
| [tests](tests) | API and scoring regressions |

## API reference

From the repository root, with the API running, use curl or replace `curl` with `curl.exe` on Windows.

```bash
curl -F "resume_file=@examples/resume.txt" -F "jd=<examples/job.txt" http://127.0.0.1:8000/analyze
```

Selected fields from the response

```json
{
  "mode": "targeted",
  "score": 62,
  "keyword_score": 60,
  "skill_score": 60,
  "impact_score": 69,
  "skill_gaps": ["docker", "postgresql"]
}
```

| Endpoint | Input and result |
| --- | --- |
| `GET /health` | Service status |
| `POST /analyze` | Multipart `resume_file`, optional `jd`, `job_title`, `use_ai`. Returns the report |
| `POST /debug-text` | Multipart `resume_file`. Returns extracted text and character count |
| `POST /boost-project` | JSON `notes`, optional `target_role`. Returns editable bullet templates |
| `POST /validate-skills` | JSON `skills` array and `resume_text`. Returns matching lines |
| `POST /check-buzzwords` | JSON `resume_text`. Returns flagged phrases and alternatives |
| `POST /interview-chat` | JSON `resume` and `user_input`, optional `job_description`, `chat_history`, `use_ai`. Returns one question |
| `GET /history` | Recent reports and score history for the supplied key |
| `GET /history/{analysis_id}` | One saved report for the supplied key |

### Optional Gemini coaching

Install `python -m pip install -r backend/requirements-ai.txt` in the backend environment. Set **GOOGLE_API_KEY** and **GEMINI_MODEL** in the server process environment, using a model available to your account. Restart the API and check **Ask Gemini for edits** or submit `use_ai=true`. Each enabled request makes one model invocation. Local interview questions use templates. The interview endpoint is available through Swagger UI.

### Data and privacy

- The server parses uploads without keeping a permanent copy of the file. Local scoring sends no data to a model provider. Coaching sends the relevant request data to Google, which may incur charges.
- Saving is off by default. When enabled, the browser keeps a random key in local storage. The API stores its hash and the report, including filename, job title and any coaching text. Anyone with the key can retrieve those reports. Clearing browser storage loses access and leaves the server records in place.
- API clients can opt in with a random `X-History-Key` header of 32–128 characters. Reuse that key to retrieve history. Email-based records from the previous feature branch are not migrated.
- This is a local development app. Add authentication, quotas and a retention policy before opening it to public uploads. Keep provider keys out of frontend variables and source control.

### Configuration and troubleshooting

| Symptom | What to check |
| --- | --- |
| Browser cannot reach API | Verify port 8000. Set `VITE_API_URL` in `frontend/.env` and restart Vite if needed. Set `CORS_ORIGINS` on the server for a different frontend origin |
| HTTP 413 or 415 | Use a PDF, DOCX or UTF-8 TXT file up to 10 MiB |
| HTTP 422 | Check the input fields. Provide 30–100,000 readable characters. Unlock PDFs, limit them to 50 pages and run OCR on scans first |
| HTTP 503 | Check optional coaching dependencies, credentials and model access, or disable coaching |
| Different history database needed | Set `RESUME_ANALYZER_DB` before starting the API. Default is `backend/resume_analyzer.db` |

## Testing

Use the virtual environment’s Python from the root. On Windows the executable is `.venv\Scripts\python.exe`.

```bash
python -m unittest discover -s tests -v
cd frontend
npm ci
npm run build
```

The suite creates sample PDF and DOCX documents, checks the published example score, tests report isolation and exercises error handling. Gemini calls are mocked. No live credentials are required.

### Upgrading from main

Run `backend.app:app` from the repository root. The upload field remains `resume_file`. Both analysis and interview routes now return JSON objects instead of formatted strings. Use `score` and `feedback` for analysis and `message` for chat. The interview endpoint also accepts the older `jd` name.
