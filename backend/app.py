from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path

from fastapi import FastAPI, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import AliasChoices, BaseModel, Field

from .analyzer import analyze_resume, boost_project, buzzword_report, skill_proof
from .coaching import CoachingUnavailable, coach
from .database import get_analysis, init_db, list_analyses, save_analysis, score_history
from .utils.file_loader import extract_resume_text


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(lifespan=lifespan, title="Student Resume Analyzer", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"
    ).split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProjectRequest(BaseModel):
    notes: str = Field(min_length=10, max_length=5000)
    target_role: str | None = Field(default=None, max_length=120)


class SkillProofRequest(BaseModel):
    skills: list[str] = Field(min_length=1, max_length=50)
    resume_text: str = Field(min_length=20, max_length=100000)


class BuzzwordRequest(BaseModel):
    resume_text: str = Field(min_length=20, max_length=100000)


class ChatRequest(BaseModel):
    resume: str = Field(min_length=20, max_length=100000)
    job_description: str | None = Field(
        default=None,
        max_length=30000,
        validation_alias=AliasChoices("job_description", "jd"),
    )
    use_ai: bool = False
    user_input: str = Field(min_length=1, max_length=2000)
    chat_history: list[dict[str, str]] | str = Field(default_factory=list)


def history_id(key: str) -> str:
    if len(key) < 32 or len(key) > 128:
        raise HTTPException(400, "Use a random history key with 32 to 128 characters.")
    return sha256(key.encode()).hexdigest()


def _read_resume(upload: UploadFile) -> tuple[str, str]:
    filename = Path((upload.filename or "resume").replace(chr(92), "/")).name
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx", ".txt"}:
        raise HTTPException(415, "Upload a PDF, DOCX or UTF-8 TXT file.")
    limit = 10 * 1024 * 1024
    data = upload.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, "Resume exceeds 10 MiB.")
    try:
        text = extract_resume_text(data, suffix)
    except Exception as exc:
        raise HTTPException(
            422, "Cannot read this file. Try an unlocked PDF, DOCX or UTF-8 TXT."
        ) from exc
    if not 30 <= len(text) <= 100000:
        raise HTTPException(
            422, "Provide 30 to 100,000 readable characters. Scanned images need OCR."
        )
    return text, filename


def coaching(task, **context):
    try:
        return coach(task, **context)
    except CoachingUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "student-resume-analyzer"}


@app.post("/analyze")
def analyze(
    resume_file: UploadFile,
    jd: str = Form("", max_length=30000),
    job_title: str = Form("", max_length=120),
    use_ai: bool = Form(False),
    x_history_key: str | None = Header(None),
) -> dict:
    owner = history_id(x_history_key) if x_history_key is not None else None
    text, filename = _read_resume(resume_file)
    report = analyze_resume(text, jd.strip(), job_title.strip() or None)
    report["filename"] = filename
    if use_ai:
        report["coaching"] = coaching(
            "Give three concise resume edits based on the report. Explain the evidence for each. Do not change the score.",
            resume=text,
            jd=jd,
            report=report,
        )
    if owner:
        report["analysis_id"] = save_analysis(
            owner=owner,
            mode=report["mode"],
            filename=filename,
            job_title=report["job_title"],
            score=report["score"],
            report_json=json.dumps(report),
        )
    return report


@app.post("/debug-text")
def debug_text(resume_file: UploadFile) -> dict:
    text, filename = _read_resume(resume_file)
    return {"filename": filename, "characters": len(text), "text": text}


@app.post("/boost-project")
def project_booster(request: ProjectRequest) -> dict:
    return {"bullets": boost_project(request.notes, request.target_role)}


@app.post("/validate-skills")
def validate_skills(request: SkillProofRequest) -> dict:
    return {"results": skill_proof(request.skills, request.resume_text)}


@app.post("/check-buzzwords")
def check_buzzwords(request: BuzzwordRequest) -> dict:
    return {"matches": buzzword_report(request.resume_text)}


@app.get("/history")
def history(x_history_key: str = Header(...)) -> dict:
    owner = history_id(x_history_key)
    return {"analyses": list_analyses(owner), "score_history": score_history(owner)}


@app.get("/history/{analysis_id}")
def report_history(analysis_id: int, x_history_key: str = Header(...)) -> dict:
    report = get_analysis(analysis_id, history_id(x_history_key))
    if not report:
        raise HTTPException(404, "Analysis not found.")
    return report


@app.post("/interview-chat")
def interview_chat(request: ChatRequest) -> dict:
    focus = "the target role" if request.job_description else "your resume"
    previous = (
        len(request.chat_history)
        if isinstance(request.chat_history, list)
        else int(bool(request.chat_history))
    )
    question = (
        f"Based on {focus}, tell me about a project where you used one of these skills: "
        f"{', '.join(analyze_resume(request.resume).get('strengths', [])[:4]) or 'a key skill'}."
    )
    if previous:
        question = "Thanks. Can you quantify the result of that work and explain what you personally owned?"
    if request.use_ai:
        question = coaching(
            "Ask exactly one relevant technical interview question based on the last reply and the supplied experience.",
            **request.model_dump(),
        )
    return {
        "message": question,
        "question_number": previous + 1,
        "suggested_follow_up": "Use the STAR structure: situation, task, action, result.",
    }
