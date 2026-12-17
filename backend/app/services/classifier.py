"""Deterministic + evidence-driven failure classifier for ETL/ELT incidents."""

from dataclasses import dataclass
from typing import Any, Dict, List, Tuple


@dataclass
class ClassificationResult:
    category: str
    confidence: str  # LOW | MEDIUM | HIGH
    explanation: str
    matched_signals: List[str]


CATEGORY_RULES: List[Tuple[str, Tuple[str, ...], str]] = [
    (
        "SCHEMA_MISMATCH",
        (
            "columnnotfound",
            "schemamismatch",
            "does not exist",
            "column not found",
            "renamed column",
            "unexpected column",
            "missing column",
            "field mapping",
            "schema mismatch",
            "unknown column",
            "expected column",
            "received column",
        ),
        "Log/error contains missing or mismatched column/schema indicators.",
    ),
    (
        "API_FAILURE",
        (
            "429",
            "too many requests",
            "rate limit",
            "ratelimit",
            "retry-after",
            "api error",
            "http 502",
            "http 503",
            "http 504",
            "endpoint unreachable",
            "rest api",
            "upstream api",
        ),
        "Log/error indicates external API rate-limiting or HTTP transport failure.",
    ),
    (
        "MISSING_DATA",
        (
            "missing data",
            "0 rows",
            "zero rows",
            "no records found",
            "empty partition",
            "missing partition",
            "incomplete source",
            "row count 0",
            "expected records",
            "no data available",
            "empty dataset",
            "missing_data",
        ),
        "Log/error indicates missing, empty, or incomplete upstream records/partitions.",
    ),
    (
        "DATABASE_CONNECTION",
        (
            "connection refused",
            "could not connect to server",
            "operationalerror",
            "connection timed out",
            "psycopg2",
            "pg_isready",
            "database unavailable",
            "pool exhausted",
            "broken pipe",
            "connection reset",
        ),
        "Log/error indicates database connectivity or network handshake failure.",
    ),
    (
        "PERMISSION_ERROR",
        (
            "permission denied",
            "access denied",
            "unauthorized",
            "401",
            "403",
            "forbidden",
            "insufficient privilege",
            "authentication failed",
            "invalid credentials",
        ),
        "Log/error indicates authentication or authorization failure.",
    ),
    (
        "TRANSFORMATION_ERROR",
        (
            "type mismatch",
            "cannot cast",
            "invalid input syntax",
            "null value in column",
            "division by zero",
            "zerodivisionerror",
            "sql syntax",
            "dbt test failed",
            "transformation failed",
            "valueerror",
        ),
        "Log/error indicates SQL or transformation expression/data-type failure.",
    ),
    (
        "DEPENDENCY_FAILURE",
        (
            "upstream task failed",
            "dependency not met",
            "upstream_failed",
            "prerequisite task",
            "dag dependency",
            "sensor timeout",
        ),
        "Log/error indicates an upstream task or DAG execution-order dependency failure.",
    ),
]


def classify_incident(
    error_message: str,
    log_content: str = "",
    parsed_metadata: Dict[str, Any] | None = None,
) -> ClassificationResult:
    """
    Classify an incident into one of the 8 supported SRS categories.
    Returns UNKNOWN if evidence is insufficient rather than fabricating a category.
    """
    text = f"{error_message or ''}\n{log_content or ''}".lower()
    if len(text.strip()) < 8:
        return ClassificationResult(
            category="UNKNOWN",
            confidence="LOW",
            explanation="Insufficient error details or log evidence to classify reliably.",
            matched_signals=[],
        )

    scores: List[Tuple[int, str, List[str], str]] = []
    for category, keywords, desc in CATEGORY_RULES:
        hits = [kw for kw in keywords if kw in text]
        if hits:
            scores.append((len(hits), category, hits, desc))

    if not scores:
        return ClassificationResult(
            category="UNKNOWN",
            confidence="LOW",
            explanation=(
                "No conclusive failure pattern matched the provided error message and logs. "
                "Additional logs or context are needed."
            ),
            matched_signals=[],
        )

    scores.sort(key=lambda item: item[0], reverse=True)
    top_count, top_category, top_hits, top_desc = scores[0]

    # Check if HTTP 429 was parsed
    if parsed_metadata and parsed_metadata.get("http_status") == 429 and top_category != "API_FAILURE":
        return ClassificationResult(
            category="API_FAILURE",
            confidence="HIGH",
            explanation="Parsed HTTP 429 rate-limit response in logs.",
            matched_signals=["http_status=429"],
        )

    confidence = "HIGH" if top_count >= 2 else "MEDIUM"
    return ClassificationResult(
        category=top_category,
        confidence=confidence,
        explanation=f"{top_desc} Matched signals: {', '.join(top_hits[:4])}.",
        matched_signals=top_hits,
    )
