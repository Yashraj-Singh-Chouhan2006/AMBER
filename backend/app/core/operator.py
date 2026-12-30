"""Development-mode operator identity helper for Phase 4 workflows.

IMPORTANT SECURITY NOTICE:
- Reading ``X-Operator-Id`` or a payload-supplied ``operator_id`` is a
  lightweight development-mode attribution mechanism ONLY.
- It is NOT authentication and NOT production-secure authorization.
- Replace or back this dependency with verified JWT/OIDC identity claims
  before deploying AMBER beyond local development.
"""

from typing import Optional

from fastapi import Header

from app.core.exceptions import AMBERException


def get_header_operator_id(
    x_operator_id: Optional[str] = Header(default=None, alias="X-Operator-Id"),
) -> Optional[str]:
    """Extract optional development-mode operator identifier from X-Operator-Id header."""
    if x_operator_id is None:
        return None
    cleaned = x_operator_id.strip()
    return cleaned or None


def resolve_operator_id(
    header_operator_id: Optional[str] = None,
    payload_operator_id: Optional[str] = None,
    required: bool = False,
) -> Optional[str]:
    """Resolve operator identity from payload or header for audit attribution."""
    candidate = (payload_operator_id or "").strip() or (header_operator_id or "").strip()
    if candidate:
        return candidate[:120]
    if required:
        raise AMBERException(
            message=(
                "Operator identity is required for this action "
                "(supply X-Operator-Id header or operator_id)."
            ),
            code="OPERATOR_ID_REQUIRED",
            status_code=422,
        )
    return None
