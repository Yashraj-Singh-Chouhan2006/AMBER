"""Health and readiness check endpoints."""

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.models.domain import utc_now
from app.schemas.common import HealthResponse
from app.services.computer_vision.onnx_detector import get_cv_health

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API availability and database connectivity."""
    settings = get_settings()
    db.execute(text("SELECT 1"))
    return HealthResponse(
        status="ok",
        service="amber-backend",
        version=settings.app_version,
        database="connected",
        timestamp=utc_now(),
    )


@router.get("/ready")
def readiness_check(db: Session = Depends(get_db)) -> JSONResponse:
    """Verify database, India boundary polygon, and CV checkpoint readiness."""
    settings = get_settings()
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    boundary_path = settings.resolve_path(settings.india_boundary_path)
    boundary_ok = boundary_path.is_file()

    cv_health = get_cv_health()
    cv_ok = cv_health.status == "ready"
    firms_key_configured = bool((settings.firms_map_key or "").strip())

    ready = db_ok and boundary_ok
    payload = {
        "status": "ready" if ready else "not_ready",
        "service": "amber-backend",
        "version": settings.app_version,
        "environment": settings.environment,
        "checks": {
            "database": "ok" if db_ok else "unavailable",
            "india_boundary": "ok" if boundary_ok else "missing",
            "cv_model": "available" if cv_ok else "unavailable",
            "firms_map_key": "configured" if firms_key_configured else "missing",
        },
        "timestamp": utc_now().isoformat(),
    }
    return JSONResponse(status_code=200 if ready else 503, content=payload)
