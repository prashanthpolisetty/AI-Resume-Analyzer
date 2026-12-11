"""Extract text without making a second, named copy of an upload."""

from io import BytesIO
from zipfile import ZipFile

import pymupdf
from docx import Document


def extract_resume_text(data: bytes, suffix: str) -> str:
    if suffix == ".pdf":
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            if pdf.needs_pass or len(pdf) > 50:
                raise ValueError("Unsupported PDF")
            return "\n".join(p.get_text() for p in pdf).strip()
    if suffix == ".docx":
        with ZipFile(BytesIO(data)) as archive:
            if sum(i.file_size for i in archive.infolist()) > 40 * 1024 * 1024:
                raise ValueError("DOCX content too large")
        doc = Document(BytesIO(data))
        parts = [p.text for p in doc.paragraphs]
        parts.extend(c.text for t in doc.tables for row in t.rows for c in row.cells)
        return "\n".join(parts).strip()
    if suffix == ".txt":
        return data.decode("utf-8-sig").strip()
    raise ValueError("Unsupported file type")
