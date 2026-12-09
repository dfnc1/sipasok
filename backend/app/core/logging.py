from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

_SENSITIVE_KEYS = frozenset(
    {
        "password",
        "password_hash",
        "new_password",
        "authorization",
        "access_token",
        "token",
        "jwt_secret_key",
        "secret",
        "seed_admin_password",
    }
)


def _configure_security_logger() -> logging.Logger:
    logger = logging.getLogger("sipasok.security")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


security_logger = _configure_security_logger()


def sanitize_log_value(value: Any) -> Any:
    if isinstance(value, str):
        # Strip CR/LF to prevent log injection (CWE-117).
        return value.replace("\r", " ").replace("\n", " ")
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for k, v in value.items():
            key_str = str(k)
            if key_str.lower() in _SENSITIVE_KEYS:
                cleaned[key_str] = "[REDACTED]"
            else:
                cleaned[key_str] = sanitize_log_value(v)
        return cleaned
    if isinstance(value, (list, tuple)):
        return [sanitize_log_value(item) for item in value]
    return value


def build_security_payload(event: str, **fields: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": sanitize_log_value(event),
    }
    for key, value in fields.items():
        if key.lower() in _SENSITIVE_KEYS:
            payload[key] = "[REDACTED]"
        else:
            payload[key] = sanitize_log_value(value)
    return payload


def log_security_event(event: str, level: int = logging.INFO, **fields: Any) -> dict[str, Any]:
    payload = build_security_payload(event, **fields)
    security_logger.log(level, json.dumps(payload, ensure_ascii=False))
    return payload
