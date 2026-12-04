# COLD SIGHT — System Architecture

## 1. Multi-Tier Architecture
COLD SIGHT separates responsibilities across four decoupled tiers:
1. **Frontend (`frontend/`):** Static modular HTML5/CSS3/ES6+ web application consuming the Express REST API via JWT-authenticated `fetch` calls. Uses Chart.js for telemetry/analytics and Leaflet.js for route tracking.
2. **Main Backend (`backend/`):** Express.js orchestration API handling authentication, RBAC, Zod request validation, MongoDB persistence across 15 Mongoose collections, IoT ingestion, weather/fallback estimation, cryptographic event signing/verification, and AI service integration.
3. **AI/ML Service (`ai-service/`):** Stateless FastAPI service authenticated with `X-Service-Key`, running Q10/Arrhenius degradation physics, spoilage risk classification, VoI analysis, estimated cooler health, route comparison, and dynamic pricing.
4. **Edge / IoT (`iot/`):** ESP32 firmware (`cold_sight_sensor.ino`) and Python telemetry simulator (`sensor_simulator.py`) streaming timestamped readings over HTTP `POST /api/sensors/ingest`.

## 2. Provenance Separation
Every measurement and estimate is tagged with an explicit provenance enum (`IOT_MEASURED`, `IOT_SIMULATED`, `EXTERNAL_ESTIMATE`, `SIMULATED_FALLBACK`, `AI_GENERATED`, `VERIFIED_SYSTEM`) so simulated or estimated data is never misrepresented as physical cargo telemetry.
