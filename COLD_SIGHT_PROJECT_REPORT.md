# COLD SIGHT — Detailed Engineering & Project Report
### AI-Powered Intelligent Cold-Chain Management System
**Tagline:** *See the Risk. Save the Freshness.*

---

## 1. Executive Summary & Problem Statement
Post-harvest spoilage during refrigerated transit and cold-storage handling creates major economic losses for farmers, supply-chain disputes over thermal liability, and preventable food waste. Conventional cold-chain monitors act as passive temperature loggers after spoilage has already occurred, or merge external weather approximations with direct probe telemetry without clear provenance boundaries.

**COLD SIGHT** resolves these limitations through an integrated, four-tier cold-chain intelligence platform that delivers:
1. **Dual-Mode Provenance-Separated Monitoring:** Direct IoT hardware/simulator telemetry (`IOT_MEASURED`, `IOT_SIMULATED`) cleanly separated from Sensorless ambient weather & route dwell estimation (`EXTERNAL_ESTIMATE`).
2. **Physics-Based Shelf-Life & Uncertainty Forecasting:** Discrete-time **Q10 + Arrhenius** quality degradation physics, tropical chilling-injury adjustments, uncertainty bounds, Value of Information (`inspectionPriority`), and estimated cooler-health diagnostics.
3. **Freshness Rescue & Dynamic Pricing Engine:** Automated rescue compatibility scoring, distance/ETA vs. quality-window verification, Coastal Karnataka buyer discovery, farmer-approved route redirection, and commercial markdown guidance.
4. **Tamper-Evident Cryptographic Audit Ledger:** Canonical JSON event serialization, sequential **SHA-256 hash chaining**, and **Ed25519 digital signatures** capable of flagging tampered payloads or broken chains.
5. **Isolated Coastal Karnataka Simulation & Governance:** A deterministic seeded simulation engine (`isDemoData: true`), interactive Admin Simulation Control Center, and local 4-tier hosting.

---

## 2. Four-Tier System Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│ 1. FRONTEND (frontend/ — HTML5, CSS3 Dark UI, Vanilla ES6 Modules)       │
│  • 20 Operational & Admin Views • Chart.js 4 • MapLibre GL (OpenFreeMap) │
│  • Global Demo Bar • Collapsible Intelligence Assistant • RBAC Auth UI   │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ HTTPS / REST JSON (JWT + Role RBAC)
┌───────────────────────────────▼──────────────────────────────────────────┐
│ 2. BACKEND API (backend/ — Node.js + Express + Zod + Mongoose)           │
│  • 15 Route Modules • 17 MongoDB Collections • Open-Meteo Weather Client │
│  • Ed25519 / SHA-256 Crypto Ledger • Demo Seed / Simulation / Reset      │
└──────────────┬───────────────────────────────────────────▲───────────────┘
               │ Internal REST (X-Service-Key)             │ IoT Ingest (X-Device-Id / Key)
┌──────────────▼─────────────────────────┐   ┌─────────────┴───────────────┐
│ 3. AI / DECISION SERVICE (ai-service/) │   │ 4. EDGE IOT & SIMULATOR     │
│  • Python 3.13 + FastAPI + SciPy/NumPy │   │  • ESP32 Firmware (.ino)    │
│  • Q10 + Arrhenius + VoI + Route Rank  │   │  • DHT22/SHT31 + DS18B20    │
│  • Dynamic Pricing & Gated Sklearn ML  │   │  • Seeded Python Simulators │
└────────────────────────────────────────┘   └─────────────────────────────┘
```

### Visual Design Language
- **Dark Charcoal & Deep Teal Theme (`variables.css`, `layout.css`, `components.css`):** Primary background `#101719`, secondary workspace `#172326`, cards `#1D2B2E`, elevated panels `#243438`, primary accent `#20D6B0`, freshness green `#65D99A`, warning amber `#FFB547`, critical red `#FF626B`.
- **Interactive Maps (`map.js`):** Local vendored **MapLibre GL v6.20.0** ES modules (`frontend/assets/vendor/maplibre-gl/`) styled with **OpenFreeMap Liberty** (`https://tiles.openfreemap.org/styles/liberty`), dark canvas integration, explicit `Origin` / `Current Location` / `Destination` markers, and corridor polylines.

---

## 3. Database Schema & Provenance Isolation (`backend/src/models/`)

Implemented **17 Mongoose models** with strict schema validation, query indexes, and `isDemoData: { type: Boolean, default: false, index: true }` isolation flags:

| Domain | Collections / Models | Key Purpose |
| :--- | :--- | :--- |
| **Access & Governance** | `User`, `AuditLog` | 4 RBAC roles (`farmer`, `transporter`, `warehouse_operator`, `admin`), `bcryptjs` password hashes, actor/action audit trail. |
| **Catalog & Shipments** | `CommodityProfile`, `Shipment`, `ShipmentLocation` | Thermal setpoints, Q10/Arrhenius constants, origin/destination/route coords, risk levels, statuses (`created`, `in_transit`, `delayed`, `at_storage`, `rescue_recommended`, `rescued_demo`, `storage_requested`, `completed`). |
| **Dual-Mode Telemetry** | `IoTDevice`, `SensorReading`, `EnvironmentalReading` | Authenticated ESP32/simulator credentials (`apiKeyHash`), `IOT_MEASURED`/`IOT_SIMULATED` probe readings, and `EXTERNAL_ESTIMATE`/`SIMULATED_FALLBACK` ambient readings. |
| **Alerts & AI** | `Alert`, `Prediction`, `Recommendation` | Threshold breaches, door-open events, shelf-life curves, uncertainty intervals, and recommended operational interventions. |
| **Storage, Pricing & Rescue** | `ColdStorageFacility`, `StorageRequest`, `PriceRecommendation`, `DemoBuyer`, `RescueOffer` | Capacity-validated rental workflows, INR/commercial markdown suggestions, 16 fictional Coastal Karnataka buyers across 8 market categories, and Freshness Rescue offer states. |
| **Cryptographic Chain** | `ShipmentEvent` | Sequence-numbered canonical payloads chained by `previousEventHash` → `currentEventHash` (SHA-256) and signed with `signature` (Ed25519). |

### Synthetic Isolation Guarantees
- `monitoringController.js` rejects simulated device ingestion targeted at non-demo shipments with `403 DEMO_ISOLATION_VIOLATION`.
- `demoResetService.js` scopes deletion queries strictly to `{ isDemoData: true }`, preserving any real operational records.
- `demoUsers.js` throws an error in `NODE_ENV=production` unless `DEMO_SEED_PASSWORD` is explicitly configured via environment variables.

---

## 4. API Surface (`backend/src/app.js` & `ai-service/app/main.py`)

### 4.1 Express REST API (`backend/`)
- `/api/health` — Database mode (`mongodb` or `in-memory-dev-fallback`), FastAPI reachability, latency, uptime.
- `/api/auth` & `/api/users` — Registration, JWT login, profile management, admin role & active-status governance.
- `/api/commodities` & `/api/shipments` — CRUD, status/delay progression, shipment timeline, hash-chain verification (`POST /records/verify`), and printable trust reports (`GET /trust-report`).
- `/api/devices`, `/api/sensors`, `/api/alerts` — Device provisioning, authenticated ingestion (`X-Device-Id`, `X-Device-Key`), alert querying & acknowledgement.
- `/api/predictions`, `/api/routes`, `/api/pricing`, `/api/analytics` — On-demand Q10/Arrhenius prediction orchestration, Freshness-First route comparison, dynamic pricing history, fleet analytics KPIs.
- `/api/storage` — Cold-storage directory filtering (`city`, commodity, temperature band) and rental allocation requests.
- `/api/admin` — Administrator system health diagnostics and `AuditLog` inspection.
- `/api/demo` — Simulation status/dashboard, start (`load`), `pause`, `resume`, `reset`, `step`, `accelerate`, `scenario`, `shipments/:id/mode`, buyer/market feeds, and Freshness Rescue evaluation/approval/completion.

### 4.2 FastAPI AI Microservice (`ai-service/`)
Protected by `X-Service-Key` (`verify_service_key`):
- `GET /health` — Service version and `experimentalMlEnabled` status.
- `POST /predict/exposure` — Mean/min/max thermal exposure, degree-hours above/below bounds, excursion duration.
- `POST /predict/shelf-life` — Remaining quality shelf life (hours), degradation %, risk tier, symmetric uncertainty bounds (`lower`, `upper`), cooler-health assessment, and non-food-safety disclaimer.
- `POST /predict/spoilage-risk` & `POST /predict/recommendations` — Spoilage risk scoring, contributing factors, and Value of Information (`inspectionPriority`).
- `POST /predict/route-comparison` & `POST /predict/dynamic-price` — Corridor ranking by projected `freshnessLossHours` and suggested price markdown range (`isCommercialEstimateOnly: true`).
- `GET /demo/scenarios` & `GET /demo/market-prices` — Standardized demo scenario definitions and illustrative INR commodity ranges.

---

## 5. AI Algorithms, Cybersecurity & IoT Edge

### 5.1 Degradation & Decision-Support Algorithms (`ai-service/app/algorithms/`)
- **Physics Degradation (`physics_model.py`, `exposure.py`):** Evaluates interval temperature deltas using both Q10 (`rate = q10^((T - T_ref)/10)`) and Arrhenius kinetics (`k = exp((-Ea/R)*(1/T_K - 1/T_ref_K))`), combined with bounded relative-humidity deviation factors and chilling-injury penalties for tropical crops (*Banana*, *Mango*, *Tomato*).
- **Risk & VoI Engine (`risk_engine.py`, `recommendations.py`):** Produces `LOW`/`MODERATE`/`HIGH`/`CRITICAL` risk levels, expands uncertainty intervals under Sensorless estimation or missing data, ranks thermal inspection priority (VoI), and never certifies biological food safety (`FOOD_SAFETY_DISCLAIMER`).
- **Experimental ML Layer (`ml_correction.py`):** Uses a `GradientBoostingRegressor` trained on `synthetic_spoilage_data.csv`, strictly disabled (`ENABLE_EXPERIMENTAL_ML=false`) until calibrated with field post-harvest datasets.

### 5.2 Cryptographic Provenance (`backend/src/services/cryptoRecordService.js`)
- Canonically serializes custody events (`canonicalStringify`) across `SHIPMENT_CREATED`, `SHIPMENT_STATUS_UPDATED`, `DOOR_OPEN_EVENT`, `CRITICAL_TEMP_EXCURSION`, `AI_PREDICTION_RECORDED`, `ALERT_ACKNOWLEDGED`, `COLD_STORAGE_ALLOCATED`, and rescue events.
- Computes chained **SHA-256** digests (`previousEventHash` starting at `GENESIS`) and signs payloads with **Ed25519**. Verification detects `MODIFIED_RECORD`, `BROKEN_HASH_CHAIN`, `SEQUENCE_GAP`, and `INVALID_SIGNATURE`.

### 5.3 IoT Hardware Firmware & Deterministic Simulator (`iot/`)
- **ESP32 Firmware (`iot/esp32/cold_sight_sensor.ino`):** Reads DHT22 ambient temperature/humidity, optional DS18B20 core probe, and magnetic reed door switch; transmits authenticated JSON packets to `/api/sensors/ingest`.
- **Deterministic Seeded Simulator (`iot/simulator/`):** Combines `sensor_simulator.py`, `shipment_scenarios.py`, and `gps_simulator.py` (`seed=20261204`) to stream gradual drift, thermal excursions, cooling recovery, door-open events, `--disconnect-step`, and `--gps-loss-step`.

---

## 6. Frontend Platform & Coastal Karnataka Localization (`frontend/`)

Implemented **20 HTML pages**, **38 modular ES6 JavaScript modules**, vendored MapLibre GL assets, and **3 CSS stylesheets**, all unified under the 3-column COLD SIGHT shell (`mountAppShell`) and localized across **Karnataka corridors**:

- **Entry & Auth (3):** `index.html`, `login.html`, `register.html`
- **Operations (8):** `dashboard.html`, `demo.html`, `shipments.html`, `shipment-create.html`, `shipment-details.html`, `monitoring.html`, `predictions.html`, `alerts.html`
- **Logistics & Value (4):** `routing.html`, `cold-storage.html`, `marketplace.html`, `pricing.html`
- **Trust, Analytics & Admin (5):** `records.html`, `trust-report.html`, `analytics.html`, `admin.html`, `profile.html`

### Six Coastal Karnataka Demo Scenarios & Freshness Rescue
1. **`CS-1001` — Normal Shipment (`Tomato`, 500 kg):** Puttur → Mangaluru (`8°C / 85% RH`, `LOW` risk, `IN_TRANSIT`).
2. **`CS-1002` — Temperature Excursion (`Fresh Fish`, 300 kg):** Kundapura → Bengaluru (`12°C / 90% RH`, `CRITICAL` risk, `DELAYED`); checks capacity constraints (e.g., excluding under-capacity buyers like *Karavali Marine Freeze Works (Demo)* at `240 kg`).
3. **`CS-1003` — Freshness Rescue (`Mango`, 750 kg):** Udupi → Mysuru (`4h` ETA vs `2h` remaining quality window, `RESCUE RECOMMENDED`) with 3 matched buyers (*Sunrise Fruit Traders*, *Manipal Orchard Collective*, *Canara Pulp & Puree Works*).
4. **`CS-1004` — Sensorless Monitoring (`Banana`, 1,000 kg):** Kundapura → Mangaluru (`EXTERNAL ENV. ESTIMATE`).
5. **`CS-1005` — Successful Recovery (`Leafy Vegetables`, 250 kg):** Bantwal → Mangaluru (`RESCUED - DEMO`).
6. **`CS-1006` — Cold Storage Allocation (`Chilled Pasteurized Milk`, 1,200 L):** Manipal Co-op → Manipal Chill Vault (`STORAGE REQUESTED`).

### Admin Simulation Control Center (`admin.html`)
Protected by Administrator RBAC (`admin@coldsight.demo`): provides live simulation start/pause/step/speed controls (`renderDemoControlBar`), one-click fault injection (`excursion`, `recovery`, `sensor_disconnect`, `gps_loss`), a custom scenario generator form, per-shipment `IoT` ↔ `Sensorless` switching, commodity profiles, user role governance, and audit logs.

---

## 7. Verification & Test Results

| Suite / Check | Scope | Observed Result |
| :--- | :--- | :--- |
| **Backend Test Suite (`backend/`)** | `npm test` (`demoEngine.test.js`, `platform.test.js`, `health.test.js` on `MongoMemoryServer`) | **3 suites passed, 14/14 tests passed** |
| **AI Service Test Suite (`ai-service/`)** | `pytest ai-service/tests -v` (`test_demo_simulation.py`, `test_health.py`, `test_predictions.py`) | **7/7 tests passed** |
| **Frontend JS Syntax** | `node --check` across all frontend `.js` files | **All 38 modules syntax-clean (0 errors)** |
| **IoT Simulator Live Ingest** | `sensor_simulator.py --shipment CS-1001 --steps 4 --interval 0 --disconnect-step 2 --gps-loss-step 3` | **HTTP 201** on steps 1, 3, 4; clean disconnect on step 2 & `SIMULATED_SIGNAL_LOSS` on step 3 |
| **Live 3-Tier & UI Checks** | Local Express + FastAPI + HTTP server + headless Edge inspection | `/api/health` (`ok`, AI reachable), `/api/demo/dashboard` (`6` scenarios, `16` buyers, `3` hubs), dark 3-col layout & OpenFreeMap attribution verified |

---

## 8. Local Hosting Architecture & Repository Status

- **Live 4-Tier Local Hosting:**
  - **Frontend (`http://127.0.0.1:3000`):** Static HTTP server serving all 20 HTML views, 38 ES6 modules, and vendored MapLibre GL assets.
  - **Express Backend API (`http://127.0.0.1:5000`):** Node.js + Express REST API connected to local `in-memory-dev-fallback` MongoDB and FastAPI AI service.
  - **FastAPI AI Service (`http://127.0.0.1:8000`):** Uvicorn physics degradation and decision-support microservice.
- **GitHub Repository (`https://github.com/Vismay1737/The-Rise.git`):** Synced on `main` through commit `4638a07` (with vendored `maplibre-gl` assets and updated report locally).

---

## 9. Assumptions, Limitations & Next Steps
- **Database Persistence:** Local development defaults to `USE_IN_MEMORY_DB=true`; production persistence requires `MONGO_URI` (MongoDB Atlas or `docker-compose.yml` MongoDB container) paired with persistent Express/FastAPI hosting for full scikit-learn/MongoDB workloads.
- **Map Vector Tiles:** OpenFreeMap Liberty styles (`tiles.openfreemap.org`) require outbound browser internet access and hardware/WebGL support for full vector basemap rendering.
- **Biological Safety & Commercial Pricing Boundaries:** Q10/Arrhenius predictions and INR Freshness Rescue values are illustrative decision-support models only—never substitutes for laboratory food-safety testing or binding buyer contracts.
