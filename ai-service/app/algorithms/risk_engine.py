from app.schemas.prediction import CommodityParams, ExposureSummary

FOOD_SAFETY_DISCLAIMER = (
    "Quality degradation estimate only. Do NOT use AI freshness predictions alone to certify food safety."
)


def classify_spoilage_risk(
    commodity: CommodityParams,
    remaining_hours: float,
    exposure: ExposureSummary,
    delay_hours: float,
    monitoring_mode: str,
) -> tuple[str, float, list[str]]:
    """
    Transparent multi-factor spoilage risk classifier returning (level, score_0_to_100, factors).
    """
    score = 0.0
    factors: list[str] = []

    life_ratio = remaining_hours / max(1.0, commodity.baselineShelfLifeHours)
    if life_ratio < 0.2:
        score += 45.0
        factors.append("Critically low estimated remaining shelf life")
    elif life_ratio < 0.45:
        score += 28.0
        factors.append("Substantial shelf-life depletion")
    elif life_ratio < 0.7:
        score += 12.0

    if exposure.maxTempC is not None and exposure.maxTempC >= commodity.criticalTempC:
        score += 32.0
        if exposure.maxTempC >= commodity.criticalTempC + 5.0:
            score += 20.0
        if commodity.category in ("fish", "dairy") and exposure.excursionMinutes >= commodity.maxExcursionMinutes:
            score += 20.0
        factors.append(f"Peak temperature ({exposure.maxTempC}°C) breached critical threshold")
    elif exposure.maxTempC is not None and exposure.maxTempC >= commodity.warningTempC:
        score += 18.0
        factors.append(f"Temperature exceeded warning threshold ({commodity.warningTempC}°C)")

    if exposure.excursionMinutes >= commodity.maxExcursionMinutes:
        score += 20.0
        factors.append(f"Prolonged temperature exposure ({int(exposure.excursionMinutes)} min)")

    if exposure.humidityDeviationPct >= 8.0:
        score += 10.0
        factors.append(f"Humidity deviation ({exposure.humidityDeviationPct}% outside optimal band)")

    if delay_hours >= 2.0:
        score += 12.0
        factors.append(f"Transportation delay ({delay_hours:.1f} hrs)")

    if exposure.doorOpenCount >= 2:
        score += 8.0
        factors.append(f"Repeated cargo door openings ({exposure.doorOpenCount} events)")

    if monitoring_mode == "sensorless":
        score += 6.0
        factors.append("Sensorless estimation mode (internal cargo temperature unmeasured)")

    if not factors:
        factors.append("Conditions within commodity target bounds")

    score = min(100.0, score)
    if score >= 70.0 or remaining_hours <= 12.0:
        level = "CRITICAL"
    elif score >= 45.0 or remaining_hours <= 36.0:
        level = "HIGH"
    elif score >= 20.0:
        level = "MODERATE"
    else:
        level = "LOW"

    return level, round(score, 1), factors


def compute_spoilage_probability_and_trend(
    commodity: CommodityParams,
    remaining_hours: float,
    degradation_pct: float,
    risk_score: float,
    exposure: ExposureSummary,
) -> tuple[float, str]:
    """Derive bounded spoilage probability (%) and freshness degradation trend."""
    weighted = 0.55 * risk_score + 0.45 * min(100.0, degradation_pct * 1.1)
    if exposure.maxTempC is not None and exposure.maxTempC >= commodity.criticalTempC:
        weighted = max(weighted, 72.0)
    prob_pct = round(max(2.0, min(98.0, weighted)), 1)

    if remaining_hours <= 12.0 or (
        exposure.maxTempC is not None and exposure.maxTempC >= commodity.criticalTempC
    ):
        trend = "CRITICAL_DROP"
    elif (
        exposure.meanTempC is not None and exposure.meanTempC >= commodity.warningTempC
    ) or exposure.excursionMinutes >= commodity.maxExcursionMinutes:
        trend = "ACCELERATED_DECAY"
    elif degradation_pct >= 18.0 or (
        exposure.meanTempC is not None and exposure.meanTempC > commodity.recommendedTempMaxC
    ):
        trend = "GRADUAL_DECLINE"
    else:
        trend = "STABLE"

    return prob_pct, trend
