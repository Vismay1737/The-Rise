# COLD SIGHT — IoT & Sensorless Integration

## 1. Physical ESP32 Hardware (`iot/esp32/cold_sight_sensor.ino`)
- Supports **ESP32 + DHT22** (required), optional **DS18B20** secondary probe, and optional **door reed switch**.
- Authenticates using `X-Device-Id` and `X-Device-Key` headers against `POST /api/sensors/ingest`.
- Sets `isSimulated: false` (`IOT_MEASURED`).

## 2. Python IoT Simulator (`iot/simulator/sensor_simulator.py`)
- Streams realistic timestamped temperature, humidity, door-open events, cooling recovery curves, and interpolated GPS coordinates.
- Always sends `isSimulated: true` so every ingested reading is tagged `IOT_SIMULATED` across database records, UI charts, alerts, and trust reports.

## 3. Sensorless Mode
- Fetches external ambient weather via Open-Meteo (`backend/src/services/weatherService.js`) or falls back to a clearly marked `SIMULATED_FALLBACK` estimator when offline.
- Computes `estimatedCargoExposureTempC` with thermal insulation damping and delay penalties, never conflating ambient weather with internal cargo measurements.
