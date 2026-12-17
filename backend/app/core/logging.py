"""Structured logging with automatic secret redaction."""

import logging
import re
from typing import Iterable

SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(sk-[A-Za-z0-9_\-]{12,})"),
    re.compile(r"(band_live_[A-Za-z0-9_\-]{8,})"),
    re.compile(r"(AIza[0-9A-Za-z\-_]{20,})"),
    re.compile(r"(?i)(api[_-]?key|password|secret|token|authorization)\s*[:=]\s*['\"]?([^\s'\",;]+)"),
    re.compile(r"(?i)(postgres(?:ql)?://[^:\s]+:)([^@\s]+)(@)"),
)


def redact_secrets(text: str, extra_secrets: Iterable[str] = ()) -> str:
    """Redact common API keys, credentials, and configured secrets from strings."""
    if not text:
        return text
    sanitized = text
    for secret in extra_secrets:
        if secret and len(secret) >= 6:
            sanitized = sanitized.replace(secret, "[REDACTED]")
    for idx, pattern in enumerate(SECRET_PATTERNS):
        if idx in (0, 1, 2):
            sanitized = pattern.sub("[REDACTED]", sanitized)
        elif idx == 3:
            sanitized = pattern.sub(r"\1=[REDACTED]", sanitized)
        elif idx == 4:
            sanitized = pattern.sub(r"\1[REDACTED]\3", sanitized)
    return sanitized


class RedactingFilter(logging.Filter):
    """Logging filter that strips sensitive values from log records."""

    def __init__(self, extra_secrets: Iterable[str] = ()) -> None:
        super().__init__()
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 6)

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_secrets(record.msg, self._extra_secrets)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    redact_secrets(a, self._extra_secrets) if isinstance(a, str) else a
                    for a in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: redact_secrets(v, self._extra_secrets) if isinstance(v, str) else v
                    for k, v in record.args.items()
                }
        return True


def configure_logging(secrets_to_redact: Iterable[str] = (), debug: bool = False) -> None:
    """Configure root logger with secret redaction."""
    level = logging.DEBUG if debug else logging.INFO
    handler = logging.StreamHandler()
    handler.addFilter(RedactingFilter(secrets_to_redact))
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
    )
    handler.setFormatter(formatter)

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(level)
