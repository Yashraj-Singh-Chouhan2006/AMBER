"""Detection event ingestion and listing endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.detection import DetectionEventCreate, DetectionEventRead
from app.services.intelligence import create_detection_event, list_detection_events

router = APIRouter(prefix="/detections", tags=["Detections"])


@router.get("", response_model=list[DetectionEventRead])
def get_detections(
    source_type: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[DetectionEventRead]:
    """List ingested detection events."""
    records = list_detection_events(db=db, source_type=source_type, limit=limit, offset=offset)
    return [DetectionEventRead.model_validate(item) for item in records]


@router.post("", response_model=DetectionEventRead, status_code=status.HTTP_201_CREATED)
def post_detection(
    payload: DetectionEventCreate, db: Session = Depends(get_db)
) -> DetectionEventRead:
    """Ingest a normalized detection event."""
    record = create_detection_event(db=db, payload=payload)
    return DetectionEventRead.model_validate(record)
