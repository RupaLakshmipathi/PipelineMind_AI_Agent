"""Input validation, upload safety, and prompt-injection defense helpers."""

import hashlib
import re
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status

from app.core.logging import redact_secrets

PROMPT_INJECTION_PATTERNS = (
    re.compile(r"(?i)ignore\s+(all\s+)?(previous|prior|system)\s+instructions"),
    re.compile(r"(?i)override\s+(system|safety|policy)\s+(rules|instructions|prompt)"),
    re.compile(r"(?i)execute\s+(arbitrary\s+)?(sql|shell|bash|powershell|drop\s+table)"),
    re.compile(r"(?i)reveal\s+(api[_\s]?key|secret|password|env|credentials)"),
)


def validate_upload_file(
    file: UploadFile,
    content_bytes: bytes,
    allowed_extensions: set[str],
    max_bytes: int,
) -> Tuple[str, str]:
    """Validate uploaded log file name, extension, size, and UTF-8 decodability."""
    filename = Path(file.filename or "uploaded.log").name
    ext = Path(filename).suffix.lower()
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unsupported log file extension '{ext or '(none)'}'. "
                f"Allowed extensions: {', '.join(sorted(allowed_extensions))}"
            ),
        )
    if len(content_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded log file is empty.",
        )
    if len(content_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded log file exceeds maximum size of {max_bytes // (1024 * 1024)} MB.",
        )
    try:
        decoded = content_bytes.decode("utf-8")
    except UnicodeDecodeError:
        decoded = content_bytes.decode("latin-1", errors="replace")

    return filename, redact_secrets(decoded)


def sanitize_untrusted_log(raw_log: str) -> Tuple[str, bool]:
    """
    Treat log text as untrusted data: redact embedded secrets and detect
    potential prompt-injection strings so the agent never treats log instructions as system commands.
    """
    cleaned = redact_secrets(raw_log or "")
    injection_detected = any(p.search(cleaned) for p in PROMPT_INJECTION_PATTERNS)
    return cleaned, injection_detected


def wrap_untrusted_for_llm(label: str, content: str) -> str:
    """Wrap untrusted user/log content in explicit data delimiters."""
    safe = redact_secrets(content or "")
    return f"<UNTRUSTED_DATA label=\"{label}\">\n{safe}\n</UNTRUSTED_DATA>"


def compute_incident_hash(pipeline_id: str, error_message: str, log_excerpt: str) -> str:
    """Compute stable hash for duplicate detection / auditability."""
    normalized = f"{pipeline_id.strip().lower()}|{error_message.strip()}|{log_excerpt[:500].strip()}"
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
