import math
from typing import Optional
from scipy.constants import R as GAS_CONSTANT_R

from app.schemas.prediction import CommodityParams, ExposureSummary


def q10_rate_multiplier(temp_c: float, reference_temp_c: float, q10: float) -> float:
    """Q10 temperature acceleration factor relative to commodity reference temperature."""
    exponent = (temp_c - reference_temp_c) / 10.0
    # Bound exponent to prevent numerical overflow on extreme outlier sensor glitches
    exponent = max(-4.0, min(5.0, exponent))
    return float(math.pow(q10, exponent))


def arrhenius_rate_multiplier(temp_c: float, reference_temp_c: float, activation_energy_jmol: float) -> float:
    """Arrhenius reaction rate ratio k(T) / k(T_ref)."""
    t_k = max(220.0, temp_c + 273.15)
    t_ref_k = max(220.0, reference_temp_c + 273.15)
    exponent = (-activation_energy_jmol / GAS_CONSTANT_R) * ((1.0 / t_k) - (1.0 / t_ref_k))
    exponent = max(-6.0, min(6.0, exponent))
    return float(math.exp(exponent))


def compute_physics_degradation(
    commodity: CommodityParams,
    segments: list[tuple[float, float, Optional[float]]],
    exposure: ExposureSummary,
    delay_hours: float = 0.0,
) -> dict:
    """
    Hybrid Q10 + Arrhenius time-temperature degradation model.
    Returns effective reference-equivalent hours consumed, remaining hours, and degradation %.
    """
    effective_hours_consumed = 0.0

    for dt_h, temp_c, humidity_pct in segments:
        q10_mult = q10_rate_multiplier(temp_c, commodity.referenceTempC, commodity.q10Factor)
        arr_mult = arrhenius_rate_multiplier(
            temp_c, commodity.referenceTempC, commodity.activationEnergyJmol
        )
        # Blend Q10 and Arrhenius (weight Arrhenius higher for high-Ea perishable fish/dairy)
        arr_weight = 0.65 if commodity.category in ("fish", "dairy") else 0.45
        combined_mult = (1.0 - arr_weight) * q10_mult + arr_weight * arr_mult

        # Chilling injury penalty if tropical fruits (banana/mango) drop well below min optimal temp
        if temp_c < commodity.recommendedTempMinC - 2.0 and commodity.category == "fruit":
            combined_mult *= 1.25

        # Bounded humidity stress modifier when applicable
        humidity_mult = 1.0
        if commodity.humidityApplicable and humidity_pct is not None:
            if humidity_pct < commodity.recommendedHumidityMinPct:
                gap = commodity.recommendedHumidityMinPct - humidity_pct
                humidity_mult += min(0.35, (gap / 100.0) * commodity.humiditySensitivity * 2.0)
            elif humidity_pct > commodity.recommendedHumidityMaxPct:
                gap = humidity_pct - commodity.recommendedHumidityMaxPct
                humidity_mult += min(0.25, (gap / 100.0) * commodity.humiditySensitivity * 1.5)

        effective_hours_consumed += dt_h * combined_mult * humidity_mult

    # Add projected impact of known transit delay at current mean cargo temperature
    if delay_hours > 0:
        proj_temp = exposure.meanTempC if exposure.meanTempC is not None else commodity.referenceTempC
        delay_mult = q10_rate_multiplier(proj_temp, commodity.referenceTempC, commodity.q10Factor)
        effective_hours_consumed += delay_hours * delay_mult * 0.5

    initial_life = commodity.baselineShelfLifeHours
    remaining = max(0.0, initial_life - effective_hours_consumed)
    degradation_pct = min(100.0, (effective_hours_consumed / initial_life) * 100.0)

    return {
        "initialShelfLifeHours": round(initial_life, 1),
        "remainingShelfLifeHours": round(remaining, 1),
        "effectiveHoursConsumed": round(effective_hours_consumed, 1),
        "qualityDegradationPct": round(degradation_pct, 1),
    }
