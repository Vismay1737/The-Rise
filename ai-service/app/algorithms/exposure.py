from datetime import datetime
from typing import Optional
import numpy as np
import pandas as pd

from app.schemas.prediction import CommodityParams, EnvironmentalPoint, ExposureSummary, ReadingPoint


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def compute_exposure_summary(
    commodity: CommodityParams,
    readings: list[ReadingPoint],
    env_estimates: list[EnvironmentalPoint],
    monitoring_mode: str,
    elapsed_hours: float,
) -> tuple[ExposureSummary, list[tuple[float, float, Optional[float]]]]:
    """
    Build discrete (duration_hours, temp_C, humidity_pct) segments from IoT readings
    or sensorless environmental exposure estimates.
    """
    segments: list[tuple[float, float, Optional[float]]] = []
    door_open_count = 0

    if monitoring_mode == "iot" and readings:
        ordered = sorted(readings, key=lambda r: _parse_iso(r.recordedAt))
        temps = [r.temperatureC for r in ordered]
        hums = [r.humidityPct for r in ordered if r.humidityPct is not None]
        door_open_count = sum(1 for r in ordered if r.doorOpen)

        if len(ordered) == 1:
            dt_h = max(0.25, elapsed_hours or 0.5)
            segments.append((dt_h, ordered[0].temperatureC, ordered[0].humidityPct))
        else:
            for idx in range(len(ordered) - 1):
                t0 = _parse_iso(ordered[idx].recordedAt)
                t1 = _parse_iso(ordered[idx + 1].recordedAt)
                dt_h = max(1 / 60.0, min(6.0, (t1 - t0).total_seconds() / 3600.0))
                avg_t = 0.5 * (ordered[idx].temperatureC + ordered[idx + 1].temperatureC)
                h0 = ordered[idx].humidityPct
                h1 = ordered[idx + 1].humidityPct
                avg_h = 0.5 * (h0 + h1) if (h0 is not None and h1 is not None) else (h0 or h1)
                segments.append((dt_h, avg_t, avg_h))
    elif env_estimates:
        ordered = sorted(env_estimates, key=lambda e: _parse_iso(e.recordedAt))
        temps = [e.estimatedCargoExposureTempC for e in ordered]
        hums = [e.ambientHumidityPct for e in ordered if e.ambientHumidityPct is not None]
        if len(ordered) == 1:
            dt_h = max(0.5, elapsed_hours or 1.0)
            segments.append((dt_h, ordered[0].estimatedCargoExposureTempC, ordered[0].ambientHumidityPct))
        else:
            for idx in range(len(ordered) - 1):
                t0 = _parse_iso(ordered[idx].recordedAt)
                t1 = _parse_iso(ordered[idx + 1].recordedAt)
                dt_h = max(0.1, min(6.0, (t1 - t0).total_seconds() / 3600.0))
                avg_t = 0.5 * (
                    ordered[idx].estimatedCargoExposureTempC
                    + ordered[idx + 1].estimatedCargoExposureTempC
                )
                segments.append((dt_h, avg_t, ordered[idx].ambientHumidityPct))
    else:
        # Fallback to nominal reference temperature when no telemetry or estimates exist yet
        temps = [commodity.referenceTempC]
        hums = []
        if elapsed_hours > 0:
            segments.append((elapsed_hours, commodity.referenceTempC, None))

    degree_hours = 0.0
    excursion_minutes = 0.0
    for dt_h, temp_c, _ in segments:
        if temp_c > commodity.recommendedTempMaxC:
            degree_hours += (temp_c - commodity.recommendedTempMaxC) * dt_h
        if temp_c >= commodity.warningTempC or temp_c < commodity.recommendedTempMinC - 1.5:
            excursion_minutes += dt_h * 60.0

    humidity_dev = 0.0
    if commodity.humidityApplicable and hums:
        hum_series = pd.Series(hums, dtype="float64")
        mean_h = float(hum_series.mean())
        if mean_h < commodity.recommendedHumidityMinPct:
            humidity_dev = commodity.recommendedHumidityMinPct - mean_h
        elif mean_h > commodity.recommendedHumidityMaxPct:
            humidity_dev = mean_h - commodity.recommendedHumidityMaxPct

    arr = np.array(temps, dtype=float)
    summary = ExposureSummary(
        degreeHoursAboveThreshold=round(float(degree_hours), 2),
        excursionMinutes=round(float(excursion_minutes), 1),
        meanTempC=round(float(arr.mean()), 2) if arr.size else None,
        maxTempC=round(float(arr.max()), 2) if arr.size else None,
        minTempC=round(float(arr.min()), 2) if arr.size else None,
        humidityDeviationPct=round(float(humidity_dev), 1),
        doorOpenCount=door_open_count,
        sampleCount=len(readings) if monitoring_mode == "iot" and readings else len(env_estimates),
    )
    return summary, segments
