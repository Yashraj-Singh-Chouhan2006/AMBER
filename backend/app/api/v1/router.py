"""API v1 router aggregation."""

from fastapi import APIRouter

from app.api.v1 import (
    alerts,
    auth,
    correlation,
    cv,
    dashboard,
    detections,
    evidence,
    health,
    incidents,
    satellite,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(incidents.router)
api_v1_router.include_router(detections.router)
api_v1_router.include_router(alerts.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(satellite.router)
api_v1_router.include_router(cv.router)
api_v1_router.include_router(correlation.router)
api_v1_router.include_router(evidence.router)
