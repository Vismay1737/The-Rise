from datetime import datetime
from typing import Optional
import numpy as np

from app.schemas.prediction import (
    CommodityParams,
    CoolerHealthEstimate,
    ExposureSummary,
    ReadingPoint,
    VoIAnalysis,
)


def compute_uncertainty_and_confidence(
    remaining_hours: float,
    baseline_hours: float,
    monitoring_mode: str,
    exposure: ExposureSummary,
    data_quality_grade: str = "HIGH",
) -> tuple[str, float, float]:
    """Compute confidence label and symmetric uncertainty bounds around remaining shelf life."""
    base_rel_uncertainty = 0.08 if monitoring_mode == "iot" else 0.24
    if exposure.sampleCount < 3:
        base_rel_uncertainty += 0.08
    if exposure.excursionMinutes > 0:
        base_rel_uncertainty += 0.05
    if data_quality_grade == "POOR":
        base_rel_uncertainty += 0.16
    elif data_quality_grade == "DEGRADED":
        base_rel_uncertainty += 0.08

    half_width = max(4.0, remaining_hours * min(0.5, base_rel_uncertainty))
    lower = max(0.0, round(remaining_hours - half_width, 1))
    upper = min(round(baseline_hours, 1), round(remaining_hours + half_width, 1))

    if data_quality_grade == "POOR":
        confidence = "LOW"
    elif data_quality_grade == "DEGRADED" and monitoring_mode == "iot":
        confidence = "MEDIUM"
    elif monitoring_mode == "iot" and exposure.sampleCount >= 5 and base_rel_uncertainty <= 0.14:
        confidence = "HIGH"
    elif monitoring_mode == "iot" or exposure.sampleCount >= 3:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"

    return confidence, lower, upper


def analyze_cooler_health(
    commodity: CommodityParams,
    readings: list[ReadingPoint],
    monitoring_mode: str,
) -> CoolerHealthEstimate:
    """Estimate cooling-system stability & recovery from temperature readings."""
    if monitoring_mode != "iot" or len(readings) < 3:
        return CoolerHealthEstimate(
            status="UNKNOWN",
            avgRecoveryMinutes=None,
            warningEvents=0,
            maintenanceRecommendation="Insufficient IoT temperature telemetry to evaluate cooling recovery.",
            isEstimatedIndicator=True,
            disclaimer="Estimated cooling-performance indicator derived from cargo temperature telemetry; not direct compressor telemetry.",
        )

    ordered = sorted(readings, key=lambda r: datetime.fromisoformat(r.recordedAt.replace("Z", "+00:00")))
    temps = [r.temperatureC for r in ordered]
    max_opt = commodity.recommendedTempMaxC
    warning_events = sum(1 for t in temps if t >= commodity.warningTempC)

    recovery_durations: list[float] = []
    excursion_start: Optional[datetime] = None
    for r in ordered:
        ts = datetime.fromisoformat(r.recordedAt.replace("Z", "+00:00"))
        if r.temperatureC > max_opt + 1.0 and excursion_start is None:
            excursion_start = ts
        elif r.temperatureC <= max_opt + 0.5 and excursion_start is not None:
            recovery_durations.append((ts - excursion_start).total_seconds() / 60.0)
            excursion_start = None

    avg_recovery = round(float(np.mean(recovery_durations)), 1) if recovery_durations else None
    std_temp = float(np.std(temps))

    if excursion_start is not None and temps[-1] >= commodity.warningTempC:
        status = "DEGRADED" if warning_events >= 3 else "RECOVERING"
        maint = "Inspect refrigeration unit airflow, door seals, and setpoint; cargo has not yet returned to target range."
    elif warning_events >= 3 or std_temp > 3.0:
        status = "UNSTABLE"
        maint = "Repeated temperature swings detected; schedule cooling unit thermostat and compressor check."
    elif avg_recovery is not None and avg_recovery > 60.0:
        status = "RECOVERING"
        maint = "Slow thermal recovery after disturbances; monitor evaporator frost and door discipline."
    else:
        status = "NORMAL"
        maint = "No cooling performance anomalies detected in recent telemetry."

    return CoolerHealthEstimate(
        status=status,
        avgRecoveryMinutes=avg_recovery,
        warningEvents=warning_events,
        maintenanceRecommendation=maint,
        isEstimatedIndicator=True,
        disclaimer="Estimated cooling-performance indicator derived from cargo temperature telemetry; not direct compressor telemetry.",
    )


def evaluate_value_of_information(
    monitoring_mode: str,
    uncertainty_span_hours: float,
    spoilage_risk: str,
    exposure: ExposureSummary,
) -> VoIAnalysis:
    """Rule-based Value of Information (VoI) assessment."""
    missing: list[str] = []
    if monitoring_mode == "sensorless":
        missing.append("Direct internal cargo temperature and humidity measurements")
    if exposure.sampleCount < 3:
        missing.append("Continuous time-series telemetry history")
    if exposure.doorOpenCount == 0 and monitoring_mode == "iot":
        missing.append("Physical visual quality check if excursion occurred")

    if monitoring_mode == "sensorless" and spoilage_risk in ("HIGH", "CRITICAL"):
        return VoIAnalysis(
            currentUncertaintyHours=round(uncertainty_span_hours, 1),
            missingInfo=missing,
            suggestedMeasurement="Perform immediate handheld probe temperature check and inspect cargo condition",
            expectedDecisionImprovement="High — replaces ambient estimate with direct cargo measurement before sell/store decision",
            inspectionPriority="HIGH",
        )
    if uncertainty_span_hours >= 30.0 or exposure.sampleCount < 3:
        return VoIAnalysis(
            currentUncertaintyHours=round(uncertainty_span_hours, 1),
            missingInfo=missing or ["Higher-frequency temperature logging"],
            suggestedMeasurement="Attach portable IoT logger or take manual spot temperature reading at next stop",
            expectedDecisionImprovement="Medium — narrows remaining shelf-life uncertainty interval",
            inspectionPriority="MEDIUM",
        )

    return VoIAnalysis(
        currentUncertaintyHours=round(uncertainty_span_hours, 1),
        missingInfo=missing,
        suggestedMeasurement="Continue routine automated telemetry monitoring",
        expectedDecisionImprovement="Low — current sensor coverage provides adequate confidence",
        inspectionPriority="LOW",
    )


def build_recommendation(
    spoilage_risk: str,
    remaining_hours: float,
    monitoring_mode: str,
    confidence: str,
    uncertainty_lower: float,
    uncertainty_upper: float,
    exposure: ExposureSummary,
    cooler_health: CoolerHealthEstimate,
    data_quality_grade: str = "HIGH",
) -> dict:
    """Generate actionable, evidence-backed decision recommendation."""
    voi = evaluate_value_of_information(
        monitoring_mode, uncertainty_upper - uncertainty_lower, spoilage_risk, exposure
    )
    if data_quality_grade == "POOR":
        voi.inspectionPriority = "HIGH"
        voi.missingInfo.append("Reliable live telemetry (poor data quality detected)")

    if spoilage_risk == "CRITICAL":
        action_code = "IMMEDIATE_INTERVENTION_AND_EARLY_SALE"
        action = "Inspect cargo immediately, move to nearest cold storage or prioritize immediate local sale/discounting"
        reason = "Critical spoilage risk or severely depleted remaining shelf life detected."
        urgency = "IMMEDIATE"
        benefit = "Limits total post-harvest loss by salvaging remaining marketable quality."
    elif cooler_health.status in ("DEGRADED", "UNSTABLE"):
        action_code = "CHECK_COOLING_AND_REROUTE"
        action = "Check cooling equipment, minimize door openings, and evaluate freshness-first routing or intermediate cold storage"
        reason = f"Estimated cooling performance is {cooler_health.status} with {cooler_health.warningEvents} warning readings."
        urgency = "HIGH"
        benefit = "Prevents compounding thermal degradation during remainder of transit."
    elif spoilage_risk == "HIGH":
        action_code = "PRIORITIZE_DELIVERY_AND_INSPECT"
        action = "Prioritize delivery, inspect shipment upon arrival, and consider early selling or controlled discounting"
        reason = "Elevated temperature exposure or transit delay has shortened remaining shelf life."
        urgency = "HIGH"
        benefit = "Captures remaining commercial value before quality crosses rejection thresholds."
    elif monitoring_mode == "sensorless" and spoilage_risk == "MODERATE":
        action_code = "VERIFY_CARGO_TEMP"
        action = "Inspect shipment at next checkpoint and verify internal cargo temperature"
        reason = "Moderate exposure risk estimated from external weather in sensorless mode."
        urgency = "MEDIUM"
        benefit = "Reduces prediction uncertainty and confirms refrigeration effectiveness."
    else:
        action_code = "CONTINUE_MONITORING"
        action = "Continue transportation under current refrigeration settings"
        reason = "Estimated shelf life and thermal conditions remain within acceptable limits."
        urgency = "LOW"
        benefit = "Maintains target freshness without unnecessary route or storage disruptions."

    return {
        "actionCode": action_code,
        "recommendedAction": action,
        "reason": reason,
        "supportingData": {
            "remainingShelfLifeHours": remaining_hours,
            "spoilageRisk": spoilage_risk,
            "excursionMinutes": exposure.excursionMinutes,
            "degreeHoursAboveThreshold": exposure.degreeHoursAboveThreshold,
            "coolerStatus": cooler_health.status,
        },
        "urgency": urgency,
        "expectedBenefit": benefit,
        "confidence": confidence,
        "voiAnalysis": voi,
        "coolerHealth": cooler_health,
    }
