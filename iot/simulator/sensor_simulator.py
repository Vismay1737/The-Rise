"""
COLD SIGHT — IoT Telemetry Simulator
Generates realistic timestamped temperature, humidity, door-open, cooling-recovery,
and GPS coordinates with configurable disturbances. All readings are explicitly marked
`isSimulated: True` (`IOT_SIMULATED`).
"""
import argparse
import json
import math
import random
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone


def _post_json(url: str, payload: dict, headers: dict) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="ignore")
        return err.code, json.loads(raw) if raw else {}


def interpolate_gps(origin: tuple[float, float], dest: tuple[float, float], progress: float) -> tuple[float, float]:
    lat = origin[0] + (dest[0] - origin[0]) * progress
    lng = origin[1] + (dest[1] - origin[1]) * progress
    return round(lat, 5), round(lng, 5)


def run_simulator(
    base_url: str,
    device_id: str,
    device_key: str,
    shipment_code: str,
    target_temp: float,
    target_humidity: float,
    steps: int,
    interval_sec: float,
    excursion_step: int,
    excursion_delta: float,
) -> None:
    origin = (36.6777, -121.6555)
    dest = (37.7490, -122.4010)
    url = f"{base_url.rstrip('/')}/api/sensors/ingest"
    headers = {
        "Content-Type": "application/json",
        "X-Device-Id": device_id,
        "X-Device-Key": device_key,
    }

    current_temp = target_temp
    print(f"[SIMULATOR] Streaming {steps} SIMULATED readings for {shipment_code} -> {url}")

    for step in range(1, steps + 1):
        progress = step / max(1, steps)
        door_open = step == excursion_step

        if step == excursion_step:
            current_temp = target_temp + excursion_delta
        elif step > excursion_step:
            # Gradual exponential cooling recovery back toward target_temp
            current_temp = target_temp + (current_temp - target_temp) * 0.62
        else:
            current_temp = target_temp + math.sin(step * 0.7) * 0.4 + random.uniform(-0.2, 0.2)

        humidity = max(45.0, min(98.0, target_humidity - max(0.0, current_temp - target_temp) * 1.4))
        lat, lng = interpolate_gps(origin, dest, progress)

        payload = {
            "deviceId": device_id,
            "shipmentCode": shipment_code,
            "temperatureC": round(current_temp, 2),
            "humidityPct": round(humidity, 1),
            "doorOpen": door_open,
            "batteryPct": max(15, 100 - step),
            "lat": lat,
            "lng": lng,
            "speedKmh": round(random.uniform(48, 65), 1),
            "recordedAt": datetime.now(timezone.utc).isoformat(),
            "isSimulated": True,
        }

        try:
            status_code, data = _post_json(url, payload, headers)
            alerts = data.get("data", {}).get("alertsGenerated", 0)
            err_msg = data.get("error", {}).get("message", "") if status_code >= 400 else ""
            print(
                f"  [{step}/{steps}] SIMULATED temp={payload['temperatureC']}C "
                f"rh={payload['humidityPct']}% doorOpen={door_open} HTTP={status_code} alerts={alerts}"
                + (f" err={err_msg}" if err_msg else "")
            )
        except Exception as exc:
            print(f"  [{step}/{steps}] Failed to send reading: {exc}")

        if step < steps and interval_sec > 0:
            time.sleep(interval_sec)


def main() -> None:
    parser = argparse.ArgumentParser(description="COLD SIGHT IoT Telemetry Simulator")
    parser.add_argument("--url", default="http://127.0.0.1:5000", help="Backend base URL")
    parser.add_argument("--device-id", default="ESP32-SIM-TOMATO-01")
    parser.add_argument("--device-key", default="demo-sim-device-key-2026")
    parser.add_argument("--shipment", default="CS-1001")
    parser.add_argument("--target-temp", type=float, default=12.0)
    parser.add_argument("--target-humidity", type=float, default=90.0)
    parser.add_argument("--steps", type=int, default=8)
    parser.add_argument("--interval", type=float, default=1.0)
    parser.add_argument("--excursion-step", type=int, default=3)
    parser.add_argument("--excursion-delta", type=float, default=8.5)
    args = parser.parse_args()

    run_simulator(
        base_url=args.url,
        device_id=args.device_id,
        device_key=args.device_key,
        shipment_code=args.shipment,
        target_temp=args.target_temp,
        target_humidity=args.target_humidity,
        steps=args.steps,
        interval_sec=args.interval,
        excursion_step=args.excursion_step,
        excursion_delta=args.excursion_delta,
    )


if __name__ == "__main__":
    main()
