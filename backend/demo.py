"""Same-origin Render demo without persistent history or provider calls."""

from pathlib import Path

from fastapi import FastAPI, Request, Form, UploadFile
from fastapi.staticfiles import StaticFiles

from . import app as api

app = FastAPI(title="Resumate demo", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def limit_upload(request: Request, call_next):
    if request.method == "POST":
        from fastapi.responses import JSONResponse

        size = request.headers.get("content-length", "")
        if not size.isdigit() or len(size) > 9 or int(size) > 11 * 1024 * 1024:
            return JSONResponse(
                {"detail": "Request too large or missing size."}, status_code=413
            )
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.post("/analyze")
def analyze(
    resume_file: UploadFile,
    jd: str = Form("", max_length=30000),
    job_title: str = Form("", max_length=120),
):
    return api.analyze(resume_file, jd, job_title, use_ai=False, x_history_key=None)


@app.post("/interview-chat")
def interview_chat(request: api.ChatRequest):
    return api.interview_chat(request.model_copy(update={"use_ai": False}))


app.get("/health")(api.health)
app.post("/debug-text")(api.debug_text)
app.post("/boost-project")(api.project_booster)
app.post("/validate-skills")(api.validate_skills)
app.post("/check-buzzwords")(api.check_buzzwords)
app.mount(
    "/",
    StaticFiles(
        directory=Path(__file__).resolve().parents[1] / "frontend" / "dist", html=True
    ),
)
