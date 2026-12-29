"""Pydantic schemas for Unified Evidence Investigation (Phase 4)."""

from pydantic import BaseModel, Field

from app.schemas.correlation import CorrelationRead
from app.schemas.cv import CameraDetectionRead
from app.schemas.satellite import SatelliteObservationRead


class EvidenceInvestigateResponse(BaseModel):
    satellite_observations: list[SatelliteObservationRead]
    camera_detections: list[CameraDetectionRead]
    evidence_correlations: list[CorrelationRead]
    counts: dict[str, int]
    assessment_disclaimer: str = Field(
        default=(
            "Satellite thermal anomalies, camera candidate detections, and spatial-temporal "
            "correlations are independent evidence sources. Raw model confidence and association "
            "scores are uncalibrated heuristics, not calibrated fire probabilities or confirmed wildfires."
        )
    )
