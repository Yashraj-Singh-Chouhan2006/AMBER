"""Alert creation and listing endpoints."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.alert import AlertCreate, AlertRead
from app.services.emergency_response import create_alert, list_alerts

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertRead])
def get_alerts(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[AlertRead]:
    """List provisional and approved alerts."""
    records = list_alerts(db=db, limit=limit, offset=offset)
    return [AlertRead.model_validate(item) for item in records]


@router.post("", response_model=AlertRead, status_code=status.HTTP_201_CREATED)
def post_alert(payload: AlertCreate, db: Session = Depends(get_db)) -> AlertRead:
    """Create a provisional alert requiring operator approval."""
    record = create_alert(db=db, payload=payload)
    return AlertRead.model_validate(record)
