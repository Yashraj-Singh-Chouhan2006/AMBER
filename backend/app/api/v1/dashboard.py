"""Dashboard summary endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.alert import DashboardSummaryRead
from app.services.intelligence import get_dashboard_summary

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryRead)
def read_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummaryRead:
    """Return aggregated counts and breakdowns for the AMBER dashboard."""
    return get_dashboard_summary(db=db)
