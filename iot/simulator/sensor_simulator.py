"""
COLD SIGHT — Deterministic IoT Telemetry Simulator
Simulates ESP32 + SHT31 + DS18B20 + Magnetic Reed Switch + GPS around Coastal Karnataka.
Supports stable, gradual increase, sudden excursion, cooling recovery, door opening,
sensor disconnection, missing telemetry, GPS movement, and GPS signal loss.
"""
import argparse
import json
import math
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gps_simulator import COASTAL_WAYPOINTS, simulate_gps_step
from shipment_scenarios import DEMO_SHIPMENT_SCENARIOS


def _post_json(url: str, payload: dict, headers: dict) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="ignore")
        return err.code, json.loads(raw) if raw else {}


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
    seed: int = 20261204,
    disconnect_step: int = -1,
    gps_loss_step: int = -1,
) -> None:
    rng = random.Random(seed)
    scenario = DEMO_SHIPMENT_SCENARIOS.get(shipment_code)
    origin = scenario["origin"] if scenario else COASTAL_WAYPOINTS["PUTTUR"]
    dest = scenario["destination"] if scenario else COASTAL_WAYPOINTS["MANGALURU"]
    if scenario and device_id == "ESP32-DEMO-001" and shipment_code != "CS-1001":
        device_id = scenario["deviceId"]

    url = f"{base_url.rstrip('/')}/api/sensors/ingest"
    headers = {
        "Content-Type": "application/json",
        "X-Device-Id": device_id,
        "X-Device-Key": device_key,
    }

    current_temp = target_temp
    print(f"[SIMULATOR] Seed={seed} Streaming {steps} SIMULATED readings for {shipment_code} ({device_id}) -> {url}")

    for step in range(1, steps + 1):
        if step == disconnect_step:
            print(f"  [{step}/{steps}] SIMULATED SENSOR DISCONNECTION (missing telemetry packet)")
            if step < steps and interval_sec > 0:
                time.sleep(interval_sec)
            continue

        progress = step / max(1, steps)
        door_open = step == excursion_step

        if step == excursion_step:
            current_temp = target_temp + excursion_delta
        elif step > excursion_step:
            current_temp = target_temp + (current_temp - target_temp) * 0.65
        else:
            current_temp = target_temp + math.sin(step * 0.65) * 0.35 + rng.uniform(-0.15, 0.15)

        humidity = max(45.0, min(98.0, target_humidity - max(0.0, current_temp - target_temp) * 1.1 + rng.uniform(-0.8, 0.8)))
        gps = simulate_gps_step(origin, dest, progress, rng, signal_loss=(step == gps_loss_step))

        payload = {
            "deviceId": device_id,
            "shipmentCode": shipment_code,
            "temperatureC": round(current_temp, 2),
            "secondaryTempC": round(current_temp + 0.25, 2),
            "humidityPct": round(humidity, 1),
            "doorOpen": door_open,
            "batteryPct": max(15, 100 - step),
            "recordedAt": datetime.now(timezone.utc).isoformat(),
            "isSimulated": True,
        }
        if gps["latitude"] is not None:
            payload["lat"] = gps["latitude"]
            payload["lng"] = gps["longitude"]
            payload["speedKmh"] = gps["speedKmh"]

        try:
            status_code, data = _post_json(url, payload, headers)
            alerts = data.get("data", {}).get("alertsGenerated", 0)
            err_msg = data.get("error", {}).get("message", "") if status_code >= 400 else ""
            print(
                f"  [{step}/{steps}] SIMULATED temp={payload['temperatureC']}C "
                f"rh={payload['humidityPct']}% doorOpen={door_open} gps={gps['gpsStatus']} "
                f"HTTP={status_code} alerts={alerts}" + (f" err={err_msg}" if err_msg else "")
            )
        except Exception as exc:
            print(f"  [{step}/{steps}] Failed to send reading: {exc}")

        if step < steps and interval_sec > 0:
            time.sleep(interval_sec)


def main() -> None:
    parser = argparse.ArgumentParser(description="COLD SIGHT Deterministic IoT Telemetry Simulator")
    parser.add_argument("--url", default="http://127.0.0.1:5000")
    parser.add_argument("--device-id", default="ESP32-DEMO-001")
    parser.add_argument("--device-key", default="demo-sim-device-key-2026")
    parser.add_argument("--shipment", default="CS-1001")
    parser.add_argument("--target-temp", type=float, default=8.0)
    parser.add_argument("--target-humidity", type=float, default=85.0)
    parser.add_argument("--steps", type=int, default=6)
    parser.add_argument("--interval", type=float, default=3.0)
    parser.add_argument("--excursion-step", type=int, default=3)
    parser.add_argument("--excursion-delta", type=float, default=8.0)
    parser.add_argument("--seed", type=int, default=20261204)
    parser.add_argument("--disconnect-step", type=int, default=-1)
    parser.add_argument("--gps-loss-step", type=int, default=-1)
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
        seed=args.seed,
        disconnect_step=args.disconnect_step,
        gps_loss_step=args.gps_loss_step,
    )


if __name__ == "__main__":
    main()
