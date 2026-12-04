from datetime import datetime, timezone
from typing import Optional

from app.schemas.prediction import (
    DataQualityReport,
    EnvironmentalPoint,
    ExposureSummary,
    ReadingPoint,
)


def _parse_iso(ts: str) -> datetime:
    parsed = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def evaluate_data_quality(
    monitoring_mode: str,
    readings: list[ReadingPoint],
    env_estimates: list[EnvironmentalPoint],
    exposure: ExposureSummary,
    device_status: Optional[str] = "online",
    last_location_at: Optional[str] = None,
    gps_signal_lost: bool = False,
    now_iso: Optional[str] = None,
) -> DataQualityReport:
    """
    Detect telemetry quality faults: missing packets, implausible values, spikes,
    stale readings, GPS disconnection, and offline hardware.
    """
    score = 100.0
    issues: list[str] = []
    stale_telemetry = False
    gps_disconnected = bool(gps_signal_lost)
    sensor_offline = str(device_status or "online").lower() == "offline"
    has_spikes = False
    has_invalid = False
    latest_age_min: Optional[float] = None

    ref_now = _parse_iso(now_iso) if now_iso else datetime.now(timezone.utc)

    if monitoring_mode == "sensorless":
        score -= 22.0
        issues.append("Sensorless mode active (no direct internal cargo temperature sensor).")
        if not env_estimates:
            score -= 20.0
            issues.append("No external weather estimates recorded yet.")
    else:
        if sensor_offline:
            score -= 35.0
            issues.append("IoT sensor device reported offline / communication timeout.")

        if not readings:
            score -= 45.0
            issues.append("Missing IoT sensor readings; telemetry buffer empty.")
        else:
            ordered = sorted(readings, key=lambda r: _parse_iso(r.recordedAt))
            if len(ordered) < 3:
                score -= 12.0
                issues.append(f"Sparse telemetry history ({len(ordered)} readings recorded).")

            # Out-of-range / implausible sensor values & abnormal humidity
            for r in ordered:
                if r.temperatureC < -30.0 or r.temperatureC > 60.0:
                    has_invalid = True
                if r.humidityPct is not None and (r.humidityPct < 5.0 or r.humidityPct > 100.0):
                    has_invalid = True

            if has_invalid:
                score -= 30.0
                issues.append("Out-of-range sensor readings detected (possible probe fault).")

            # Unusual sudden spikes and long missing gaps
            max_gap_min = 0.0
            for idx in range(len(ordered) - 1):
                t0 = _parse_iso(ordered[idx].recordedAt)
                t1 = _parse_iso(ordered[idx + 1].recordedAt)
                gap_min = max(0.0, (t1 - t0).total_seconds() / 60.0)
                if gap_min > max_gap_min:
                    max_gap_min = gap_min
                temp_jump = abs(ordered[idx + 1].temperatureC - ordered[idx].temperatureC)
                if gap_min <= 5.0 and temp_jump >= 8.0:
                    has_spikes = True

            if has_spikes:
                score -= 18.0
                issues.append("Abrupt temperature spike (>= 8°C within 5 min) detected; verify sensor stability.")

            if max_gap_min >= 45.0:
                score -= 12.0
                issues.append(f"Telemetry communication gap detected ({int(max_gap_min)} min between readings).")

            if now_iso:
                latest_ts = _parse_iso(ordered[-1].recordedAt)
                latest_age_min = round(max(0.0, (ref_now - latest_ts).total_seconds() / 60.0), 1)
                if latest_age_min > 30.0:
                    stale_telemetry = True
                    score -= 25.0
                    issues.append(f"Stale telemetry ({latest_age_min} min old); do not treat as live conditions.")

    if gps_signal_lost:
        score -= 10.0
        issues.append("GPS signal lost / disconnected; location using last known coordinates.")
    elif last_location_at and now_iso:
        gps_age_min = (ref_now - _parse_iso(last_location_at)).total_seconds() / 60.0
        if gps_age_min > 45.0:
            gps_disconnected = True
            score -= 10.0
            issues.append(f"No fresh GPS fix for {int(gps_age_min)} min.")

    score = max(0.0, min(100.0, round(score, 1)))
    if score >= 80.0 and not sensor_offline and not stale_telemetry and not has_invalid:
        grade = "HIGH"
    elif score >= 50.0:
        grade = "DEGRADED"
    else:
        grade = "POOR"

    recommend_manual = bool(
        grade == "POOR"
        or sensor_offline
        or stale_telemetry
        or has_invalid
        or has_spikes
        or (monitoring_mode == "sensorless" and exposure.sampleCount < 2)
    )

    return DataQualityReport(
        score=score,
        grade=grade,
        issues=issues,
        staleTelemetry=stale_telemetry,
        gpsDisconnected=gps_disconnected,
        sensorOffline=sensor_offline,
        hasSpikes=has_spikes,
        hasInvalidValues=has_invalid,
        latestReadingAgeMinutes=latest_age_min,
        recommendManualInspection=recommend_manual,
    )
