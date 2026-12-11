from __future__ import annotations

import json
import os
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

DB_PATH = Path(
    os.getenv("RESUME_ANALYZER_DB", Path(__file__).with_name("resume_analyzer.db"))
)


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(_connect()) as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner TEXT NOT NULL,
                mode TEXT NOT NULL CHECK(mode IN ('targeted', 'general')),
                filename TEXT NOT NULL,
                job_title TEXT,
                score INTEGER NOT NULL,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_reports_owner_created
              ON reports(owner, created_at DESC);
            """
        )
        db.commit()


def save_analysis(
    *,
    owner: str,
    mode: str,
    filename: str,
    job_title: str | None,
    score: int,
    report_json: str,
) -> int:
    created_at = datetime.now(UTC).isoformat()
    with closing(_connect()) as db:
        cursor = db.execute(
            """INSERT INTO reports
               (owner, mode, filename, job_title, score, report_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (owner, mode, filename, job_title, score, report_json, created_at),
        )
        db.commit()
        return int(cursor.lastrowid)


def list_analyses(owner: str, limit: int = 20) -> list[dict[str, Any]]:
    with closing(_connect()) as db:
        rows = db.execute(
            """SELECT id, mode, filename, job_title, score, created_at
               FROM reports WHERE owner = ? ORDER BY created_at DESC LIMIT ?""",
            (owner, min(max(limit, 1), 100)),
        ).fetchall()
        return [dict(row) for row in rows]


def get_analysis(analysis_id: int, owner: str) -> dict[str, Any] | None:
    with closing(_connect()) as db:
        row = db.execute(
            "SELECT * FROM reports WHERE id = ? AND owner = ?",
            (analysis_id, owner),
        ).fetchone()
        if not row:
            return None
        result = dict(row)
        result.pop("owner")
        result["report"] = json.loads(result.pop("report_json"))
        return result


def score_history(owner: str) -> list[dict[str, Any]]:
    return [
        {"date": item["created_at"], "score": item["score"], "mode": item["mode"]}
        for item in reversed(list_analyses(owner, 100))
    ]
