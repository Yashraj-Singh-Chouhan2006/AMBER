"""Operator identity and HMAC-SHA256 Bearer JWT authentication helpers.

Supports:
1. Verified Bearer JWT tokens (``Authorization: Bearer <token>``) signed with
   ``AMBER_AUTH_SECRET`` (HS256).
2. Development-mode ``X-Operator-Id`` / payload ``operator_id`` attribution when
   ``AMBER_REQUIRE_AUTH=false`` (default for local development).
"""

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
from typing import Any, Optional

from fastapi import Header

from app.core.config import get_settings
from app.core.exceptions import AMBERException


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_operator_token(
    operator_id: str,
    role: str = "operator",
    ttl_minutes: Optional[int] = None,
) -> tuple[str, datetime]:
    """Issue a signed HS256 JWT for an operator using AMBER_AUTH_SECRET."""
    settings = get_settings()
    secret = (settings.amber_auth_secret or "").strip()
    if not secret:
        raise AMBERException(
            message="AMBER_AUTH_SECRET is not configured.",
            code="AUTH_SECRET_MISSING",
            status_code=503,
        )

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=ttl_minutes or settings.amber_token_ttl_minutes)
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": operator_id.strip()[:120],
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode())}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode())}"
    )
    sig = hmac.new(secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest()
    return f"{signing_input}.{_b64url_encode(sig)}", expires_at


def verify_operator_token(token: str) -> dict[str, Any]:
    """Verify an HS256 JWT and return its claims."""
    settings = get_settings()
    secret = (settings.amber_auth_secret or "").strip()
    if not secret:
        raise AMBERException(
            message="AMBER_AUTH_SECRET is not configured.",
            code="AUTH_SECRET_MISSING",
            status_code=503,
        )

    parts = token.strip().split(".")
    if len(parts) != 3:
        raise AMBERException(
            message="Malformed Bearer token.",
            code="INVALID_AUTH_TOKEN",
            status_code=401,
        )

    signing_input = f"{parts[0]}.{parts[1]}"
    expected_sig = hmac.new(
        secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256
    ).digest()
    try:
        provided_sig = _b64url_decode(parts[2])
        claims = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
    except Exception as exc:
        raise AMBERException(
            message="Invalid Bearer token encoding.",
            code="INVALID_AUTH_TOKEN",
            status_code=401,
        ) from exc

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise AMBERException(
            message="Bearer token signature verification failed.",
            code="INVALID_AUTH_TOKEN",
            status_code=401,
        )

    exp = claims.get("exp")
    if not isinstance(exp, (int, float)) or datetime.now(timezone.utc).timestamp() >= exp:
        raise AMBERException(
            message="Bearer token has expired.",
            code="TOKEN_EXPIRED",
            status_code=401,
        )

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        raise AMBERException(
            message="Bearer token missing operator subject.",
            code="INVALID_AUTH_TOKEN",
            status_code=401,
        )
    return claims


def get_header_operator_id(
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    x_operator_id: Optional[str] = Header(default=None, alias="X-Operator-Id"),
) -> Optional[str]:
    """Extract verified Bearer JWT subject or dev-mode X-Operator-Id header."""
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise AMBERException(
                message="Authorization header must use Bearer <token>.",
                code="INVALID_AUTH_HEADER",
                status_code=401,
            )
        claims = verify_operator_token(token)
        return str(claims["sub"])[:120]

    settings = get_settings()
    if settings.amber_require_auth:
        raise AMBERException(
            message="Bearer authentication is required (AMBER_REQUIRE_AUTH=true).",
            code="AUTH_REQUIRED",
            status_code=401,
        )

    if x_operator_id is None:
        return None
    cleaned = x_operator_id.strip()
    return cleaned or None


def resolve_operator_id(
    header_operator_id: Optional[str] = None,
    payload_operator_id: Optional[str] = None,
    required: bool = False,
) -> Optional[str]:
    """Resolve operator identity from verified header/token or payload."""
    settings = get_settings()
    if settings.amber_require_auth:
        if header_operator_id:
            return header_operator_id[:120]
        if required:
            raise AMBERException(
                message="Verified Bearer token is required for this action.",
                code="AUTH_REQUIRED",
                status_code=401,
            )
        return None

    candidate = (payload_operator_id or "").strip() or (header_operator_id or "").strip()
    if candidate:
        return candidate[:120]
    if required:
        raise AMBERException(
            message=(
                "Operator identity is required for this action "
                "(supply Authorization: Bearer <token>, X-Operator-Id, or operator_id)."
            ),
            code="OPERATOR_ID_REQUIRED",
            status_code=422,
        )
    return None
