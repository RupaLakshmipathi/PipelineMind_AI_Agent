"""Pipeline log parser that extracts structured operational metadata safely."""

import re
from typing import Any, Dict, List, Optional

from app.core.security import sanitize_untrusted_log

TIMESTAMP_RE = re.compile(
    r"(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"
)
PIPELINE_RE = re.compile(r"(?i)(?:pipeline[_\s-]?(?:id|name)?|dag)\s*[:=]\s*['\"]?([a-zA-Z0-9_.\-]+)['\"]?")
TASK_RE = re.compile(r"(?i)(?:task[_\s-]?(?:id|name)?|step|stage|operator)\s*[:=]\s*['\"]?([a-zA-Z0-9_.\-]+)['\"]?")
ERROR_CLASS_RE = re.compile(
    r"\b([A-Z][A-Za-z0-9]*(?:Exception|Error|Failure|Fault))\s*[:\-]\s*(.+)"
)
HTTP_STATUS_RE = re.compile(r"(?i)(?:http(?:\s*error)?|status(?:\s*code)?)\s*[:=]?\s*(4\d{2}|5\d{2})")
EXPECTED_COL_RE = re.compile(r"(?i)expected(?:\s+source)?(?:\s+column)?\s*[:=]?\s*['\"]?([a-zA-Z0-9_]+)['\"]?")
ACTUAL_COL_RE = re.compile(
    r"(?i)(?:actual|received|found)(?:\s+source)?(?:\s+column)?\s*[:=]?\s*['\"]?([a-zA-Z0-9_]+)['\"]?"
)
MISSING_COL_RE = re.compile(
    r"(?i)column\s+['\"]?([a-zA-Z0-9_]+)['\"]?\s+(?:does not exist|not found|missing)"
)


def parse_pipeline_log(
    raw_log: str,
    fallback_error_message: str = "",
    fallback_pipeline_name: str = "",
) -> Dict[str, Any]:
    """
    Parse raw pipeline log text into structured fields and supporting evidence lines.
    Treats logs strictly as untrusted data and redacts secrets.
    """
    cleaned_log, injection_detected = sanitize_untrusted_log(raw_log)
    cleaned_err, err_injection = sanitize_untrusted_log(fallback_error_message)
    combined_text = f"{cleaned_err}\n{cleaned_log}".strip()

    lines = [line.strip() for line in cleaned_log.splitlines() if line.strip()]
    error_lines: List[str] = []
    for line in lines:
        lower = line.lower()
        if any(tok in lower for tok in ("error", "exception", "failed", "fatal", "traceback", "429", "timeout", "denied", "missing", "mismatch")):
            error_lines.append(line)

    timestamps = TIMESTAMP_RE.findall(combined_text)
    pipeline_match = PIPELINE_RE.search(combined_text)
    task_match = TASK_RE.search(combined_text)
    error_class_match = ERROR_CLASS_RE.search(combined_text)
    http_match = HTTP_STATUS_RE.search(combined_text)
    expected_col_match = EXPECTED_COL_RE.search(combined_text)
    actual_col_match = ACTUAL_COL_RE.search(combined_text)
    missing_col_match = MISSING_COL_RE.search(combined_text)

    error_type: Optional[str] = error_class_match.group(1) if error_class_match else None
    extracted_error_msg: Optional[str] = (
        error_class_match.group(2).strip() if error_class_match else None
    )
    if not extracted_error_msg and cleaned_err:
        extracted_error_msg = cleaned_err.splitlines()[0].strip()

    columns_mentioned: List[str] = []
    for m in (expected_col_match, actual_col_match, missing_col_match):
        if m and m.group(1) not in columns_mentioned:
            columns_mentioned.append(m.group(1))

    return {
        "pipeline_name": pipeline_match.group(1) if pipeline_match else fallback_pipeline_name or None,
        "task_name": task_match.group(1) if task_match else None,
        "error_type": error_type,
        "error_message": extracted_error_msg,
        "timestamp": timestamps[0] if timestamps else None,
        "http_status": int(http_match.group(1)) if http_match else None,
        "expected_column": expected_col_match.group(1) if expected_col_match else (missing_col_match.group(1) if missing_col_match else None),
        "actual_column": actual_col_match.group(1) if actual_col_match else None,
        "columns_mentioned": columns_mentioned,
        "line_count": len(lines),
        "key_log_lines": error_lines[:8],
        "prompt_injection_flagged": injection_detected or err_injection,
        "cleaned_log": cleaned_log,
    }
