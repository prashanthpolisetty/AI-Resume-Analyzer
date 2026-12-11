import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf
from docx import Document
from fastapi.testclient import TestClient

from backend import database
from backend.analyzer import analyze_resume, find_skills
from backend.app import app

RESUME = Path("examples/resume.txt").read_bytes()
JOB = Path("examples/job.txt").read_text()
KEY = {"X-History-Key": "a" * 32}


class AnalyzerTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(database, "DB_PATH", Path(tmp.name) / "test.db"))
        self.client = self.enterContext(TestClient(app))

    def upload(self, name="cv.txt", payload=RESUME, path="/analyze", **kwargs):
        return self.client.post(path, files={"resume_file": (name, payload)}, **kwargs)

    def test_demo(self):
        report = self.upload().json()
        self.assertEqual(report["mode"], "general")
        self.assertNotIn("analysis_id", report)
        self.assertEqual(
            self.client.get("/history", headers=KEY).json()["analyses"], []
        )

    def test_targeted(self):
        r = self.upload(data={"jd": JOB}).json()
        self.assertEqual(r["skill_gaps"], ["docker", "postgresql"])
        self.assertEqual(r["score"], 62)
        self.assertEqual(r["impact_score"], 69)

    def test_history_isolation(self):
        r = self.upload(headers=KEY).json()
        route = f"/history/{r['analysis_id']}"
        self.assertEqual(
            self.client.get(route, headers=KEY).json()["report"]["score"], r["score"]
        )
        self.assertEqual(
            self.client.get(route, headers={"X-History-Key": "b" * 32}).status_code, 404
        )
        self.assertEqual(self.client.get("/history").status_code, 422)
        self.assertEqual(
            self.client.get("/history", headers=KEY).json()["analyses"][0]["filename"],
            "cv.txt",
        )

    def test_invalid(self):
        for filename, payload, code in [
            ("a.txt", b"", 422),
            ("a.pdf", b"corrupt", 422),
            ("a.exe", RESUME, 415),
            ("a.txt", b"a" * (10 * 1024 * 1024 + 1), 413),
        ]:
            with self.subTest(filename=filename):
                self.assertEqual(self.upload(filename, payload).status_code, code)

    def test_pdf(self):
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text((72, 72), RESUME.decode())
            r = self.upload("test.pdf", pdf.tobytes(), "/debug-text")
        self.assertIn("FastAPI", r.json()["text"])

    def test_docx_table(self):
        doc = Document()
        doc.add_table(rows=1, cols=1).cell(0, 0).text = RESUME.decode()
        buffer = io.BytesIO()
        doc.save(buffer)
        self.assertIn(
            "SQL",
            self.upload("x.docx", buffer.getvalue(), "/debug-text").json()["text"],
        )

    def test_word_boundaries(self):
        self.assertEqual(
            find_skills("JavaScript, MySQL and digital forestry."),
            ["javascript", "mysql"],
        )

    def test_no_missing_keyword_cap(self):
        jd = " ".join(f"term{i}" for i in range(40))
        report = analyze_resume(RESUME.decode(), jd)
        self.assertEqual(report["keyword_score"], 0)
        self.assertIsNone(report["skill_score"])

    def test_coaching_off(self):
        with patch.dict(os.environ, {"GOOGLE_API_KEY": ""}):
            self.assertEqual(self.upload(data={"use_ai": "true"}).status_code, 503)

    def test_coaching(self):
        with patch("backend.app.coach", return_value="Clarify API ownership.") as coach:
            r = self.upload(data={"use_ai": "true", "jd": JOB}).json()
            coach.assert_called_once()
            self.assertEqual(r["score"], 62)
            self.assertIn("ownership", r["coaching"])

    def test_tools(self):
        text = RESUME.decode() + " Team player"
        for path, payload, key in [
            ("boost-project", {"notes": "a document search tool"}, "bullets"),
            ("check-buzzwords", {"resume_text": text}, "matches"),
            ("validate-skills", {"resume_text": text, "skills": ["Python"]}, "results"),
            (
                "interview-chat",
                {"resume": text, "user_input": "Start", "jd": JOB},
                "message",
            ),
        ]:
            self.assertTrue(self.client.post("/" + path, json=payload).json()[key])
