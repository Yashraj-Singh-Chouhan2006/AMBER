"""JWT authentication token endpoint for AMBER operators."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.operator import create_operator_token
from app.schemas.common import UtcDateTime

router = APIRouter(prefix="/auth", tags=["Authentication"])


class TokenRequest(BaseModel):
    operator_id: str = Field(..., min_length=2, max_length=120)
    role: str = Field(default="operator", min_length=2, max_length=40)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    operator_id: str
    role: str
    expires_at: UtcDateTime


@router.post("/token", response_model=TokenResponse)
def issue_operator_token(payload: TokenRequest) -> TokenResponse:
    """Issue an HS256 Bearer JWT when AMBER_AUTH_SECRET is configured."""
    token, expires_at = create_operator_token(
        operator_id=payload.operator_id,
        role=payload.role,
    )
    return TokenResponse(
        access_token=token,
        operator_id=payload.operator_id.strip(),
        role=payload.role.strip(),
        expires_at=expires_at,
    )
