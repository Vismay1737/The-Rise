# COLD SIGHT — Project Report
### AI-Powered Intelligent Cold-Chain Management System
**Tagline:** *See the Risk. Save the Freshness.*

---

## 1. Abstract & Problem Statement
Post-harvest spoilage during refrigerated transit and storage causes significant food waste, economic loss for farmers, and supply-chain disputes. Conventional cold-chain tools either display static temperature logs too late or rely on opaque scores that conflate external weather estimates with actual cargo conditions.

**COLD SIGHT** solves this by delivering an integrated full-stack platform combining:
- Dual-mode monitoring (**IoT Mode** via ESP32/simulator and **Sensorless Mode** via external weather/delay exposure estimation)
- Commodity-specific **Q10 + Arrhenius** shelf-life physics modeling and uncertainty quantification
- Actionable decision-support (**Spoilage Risk Engine**, **Value of Information**, **Estimated Cooler Health**, **Freshness-First Routing**, **Dynamic Pricing**)
- A **Cold-Storage Rental Marketplace** with capacity validation
- **Freshness Rescue** buyer discovery and shipment redirection to recover near-spoilage cargo before total loss
- **Tamper-Evident Shipment Records** using canonical JSON, **SHA-256 hash chaining**, and **Ed25519 digital signatures**
- A strictly isolated **Realistic Demo Data & Live Simulation Engine** for Coastal Karnataka end-to-end demonstrations

---
a
## 2. System Architecture
COLD SIGHT is structured into four decoupled tiers:

1. **Frontend (`frontend/`):** Static modular HTML5, CSS3 (`variables.css`, `layout.css`, `components.css`), and ES6 JavaScript application using Chart.js 4 and Leaflet.js 1.9 inside a responsive dark-mode 3-column workspace (`#101719` / `#172326` / `#1D2B2E` / `#243438` with `#20D6B0` teal, `#65D99A` freshness green, `#FFB547` warning amber, `#FF626B` critical red, and `#9AAEAA` secondary text). Includes a global `DEMO DATA` bar (`demo-bar.js`) and dedicated **Live Demo & Freshness Rescue Engine** console (`demo.html`).
2. **Main Backend (`backend/`):** Node.js + Express.js REST API managing authentication (`bcryptjs`, JWT), RBAC across 4 roles (`farmer`, `transporter`, `warehouse_operator`, `admin`), Zod input validation, rate limiting, MongoDB/Mongoose persistence across 17 collections, Open-Meteo weather integration (with `SIMULATED_FALLBACK`), Ed25519/SHA-256 record chaining, orchestration calls to FastAPI, and `/api/demo/*` simulation/reset/rescue routes.
3. **AI/ML Service (`ai-service/`):** Python 3.13 + FastAPI microservice protected by `X-Service-Key`, running SciPy/NumPy/Pandas degradation physics, risk classification, VoI analysis, cooler-health estimation, route comparison, dynamic pricing, synthetic demo scenario/market price endpoints (`/demo/scenarios`, `/demo/market-prices`), and a gated experimental Scikit-learn layer (`ENABLE_EXPERIMENTAL_ML=false` by default).
4. **IoT Edge & Simulator (`iot/`):** Arduino/ESP32 firmware (`cold_sight_sensor.ino`) for DHT22 + optional DS18B20 + optional door reed switch, paired with a deterministic seeded Python telemetry simulator (`sensor_simulator.py`, `shipment_scenarios.py`, `gps_simulator.py`) streaming `IOT_SIMULATED` readings including excursion, cooling recovery, door open, sensor disconnect, and GPS signal loss events.

---

## 3. Implemented Modules & Key Deliverables

### 3.1 Database Schema (`backend/src/models/`)
Implemented 17 Mongoose models with validation, compound indexes, and `isDemoData` isolation flags:
- **Core Platform (15):** `User`, `CommodityProfile`, `IoTDevice`, `Shipment`, `SensorReading`, `EnvironmentalReading`, `ShipmentLocation`, `Alert`, `Prediction`, `Recommendation`, `ShipmentEvent`, `ColdStorageFacility`, `StorageRequest`, `PriceRecommendation`, `AuditLog`.
- **Freshness Rescue & Demo Engine (2):** `DemoBuyer` (8 coastal market categories), `RescueOffer` (`DISCOVERED` → `PENDING_APPROVAL` → `APPROVED_SIMULATED` → `COMPLETED_SIMULATED` / `REJECTED_NOT_FEASIBLE`).

### 3.2 Commodity Profiles & Coastal Karnataka Demo Engine (`backend/src/seed/`, `backend/src/services/`)
- Seeded 6 illustrative commodity profiles (`Tomato`, `Banana`, `Mango`, `Leafy Vegetables`, `Fresh Fish`, `Chilled Pasteurized Milk`) and illustrative INR market price ranges (`demoMarkets.js`).
- Seeded 4 RBAC demo accounts (`farmer@coldsight.demo`, `transporter@coldsight.demo`, `warehouse@coldsight.demo`, `admin@coldsight.demo`; dev default `ColdSightDemo#2026`, `DEMO_SEED_PASSWORD` required in production), 3 Coastal Karnataka cold-storage facilities (`demoFacilities.js`), and 16 fictional buyers across Mangaluru, Udupi, Manipal, Kundapura, Bantwal, and Puttur (`demoBuyers.js`).
- Seeded 6 Coastal Karnataka demonstration shipment scenarios (`demoShipments.js`):
  - `CS-1001` — **Normal Shipment (`Tomato`, 500 kg):** `LOW` risk, `IN_TRANSIT`, `8°C / 85% RH` (`SIMULATED SENSOR`).
  - `CS-1002` — **Temperature Excursion (`Fresh Fish`, 300 kg):** `CRITICAL` risk, `DELAYED`, `12°C / 90% RH`, triggers excursion alerts and Freshness Rescue compatibility/capacity checks.
  - `CS-1003` — **Freshness Rescue (`Mango`, 750 kg):** `HIGH` risk, `RESCUE RECOMMENDED` (`15°C / 82% RH`, 4h original ETA vs ~2h remaining quality window) with 3 feasible nearby buyers for simulated approval & redirect.
  - `CS-1004` — **Sensorless Monitoring (`Banana`, 1,000 kg):** `MODERATE` risk, `IN_TRANSIT`, external ambient weather & delay exposure modeling (`EXTERNAL ENV. ESTIMATE`).
  - `CS-1005` — **Successful Recovery (`Leafy Vegetables`, 250 kg):** `HIGH` risk, `RESCUED - DEMO`, completed end-to-end simulated Freshness Rescue delivery.
  - `CS-1006` — **Cold Storage Allocation (`Chilled Pasteurized Milk`, 1,200 litres):** `MODERATE` risk, `STORAGE REQUESTED`, matched with a compatible chill vault in Manipal.
- **Deterministic Live Simulation & Isolation:** `demoSimulationService.js` uses a deterministic `mulberry32` PRNG with start/pause/resume/step/accelerate controls and `iot` ↔ `sensorless` mode switching. `monitoringController.js` blocks simulated devices from writing to non-demo shipments (`403 DEMO_ISOLATION_VIOLATION`), and `demoResetService.js` wipes only `{ isDemoData: true }` documents on reset.

### 3.3 AI & Decision-Support Algorithms (`ai-service/app/algorithms/`)
- **Physics Degradation (`physics_model.py`, `exposure.py`):** Integrates discrete time-temperature intervals using commodity-specific `q10Factor`, `activationEnergyJmol`, `referenceTempC`, `baselineShelfLifeHours`, bounded humidity penalties, and tropical-fruit chilling penalties.
- **Risk & Recommendations (`risk_engine.py`, `recommendations.py`):** Produces `LOW`/`MODERATE`/`HIGH`/`CRITICAL` risk classifications, symmetric uncertainty intervals (`lower`–`upper` hours), Value of Information (`inspectionPriority`), estimated cooler-health state, and mandatory non-food-safety-certification disclaimers.
- **Logistics & Pricing (`intelligence.py`, `simulated_market_data.py`):** Ranks routes by projected thermal shelf-life loss (`freshnessLossHours`) and computes illustrative INR market ranges and suggested recovery discounts (`isCommercialEstimateOnly: true`).
- **Experimental ML Layer (`ml_correction.py`):** `GradientBoostingRegressor` trained on `ai-service/app/data/synthetic_spoilage_data.csv`, disabled by default until validated field data is available.

### 3.4 Cybersecurity & Traceability (`backend/src/services/cryptoRecordService.js`)
- Major lifecycle actions (`SHIPMENT_CREATED`, `SHIPMENT_STATUS_UPDATED`, `DOOR_OPEN_EVENT`, `CRITICAL_TEMP_EXCURSION`, `AI_PREDICTION_RECORDED`, `ALERT_ACKNOWLEDGED`, `COLD_STORAGE_ALLOCATED`) are canonically serialized (`canonicalStringify`), hashed with **SHA-256** chained to `previousEventHash` (`GENESIS` at sequence 1), and signed with **Ed25519**.
- `POST /api/shipments/:id/records/verify` audits every record and flags `MODIFIED_RECORD`, `BROKEN_HASH_CHAIN`, `SEQUENCE_GAP`, and `INVALID_SIGNATURE`.

### 3.5 Frontend Pages (`frontend/`)
Implemented 20 HTML views, 38 modular ES6 JS files, and 3 CSS stylesheets:
- **Entry & Auth:** `index.html`, `login.html`, `register.html`
- **Live Demo & Core Operations:** `demo.html`, `dashboard.html`, `shipments.html`, `shipment-create.html`, `shipment-details.html`, `monitoring.html`, `predictions.html`, `alerts.html`
- **Logistics & Value:** `routing.html`, `cold-storage.html`, `marketplace.html`, `pricing.html`
- **Trust, Analytics & Admin:** `records.html`, `trust-report.html`, `analytics.html`, `profile.html`, `admin.html`

---

## 4. Verification & Test Results

| Verification Scope | Command / Method | Observed Result |
| :--- | :--- | :--- |
| **Backend Integration, Security & Demo Engine** | `npm test` in `backend/` (Jest + Supertest + MongoMemoryServer) | **3 suites passed, 14/14 tests passed** (`tests/demoEngine.test.js`, `tests/platform.test.js`, `tests/health.test.js`) |
| **AI Physics, Decision & Simulation Endpoints** | `.\.venv\Scripts\pytest.exe ai-service/tests -v` | **7/7 passed** (`test_demo_simulation.py`, `test_health.py`, `test_predictions.py`) |
| **Live 3-Tier Stack Check** | Uvicorn (`:8000`) + Express (`:5000`) + HTTP static server (`:3000`) | `GET /api/health` returned `status: ok`, `database.mode: in-memory-dev-fallback`, `aiService.reachable: true`; `GET /api/demo/dashboard` returned 6 scenarios (`CS-1001`..`CS-1006`), 16 buyers, 3 facilities |
| **Live IoT Simulator Check** | `sensor_simulator.py --shipment CS-1001 --steps 4 --interval 0 --disconnect-step 2 --gps-loss-step 3` | Steps 1, 3, and 4 returned `HTTP=201`; step 2 cleanly simulated `SIMULATED SENSOR DISCONNECTION`; step 3 tagged `SIMULATED_SIGNAL_LOSS` |
| **Frontend JS & HTTP Check** | `node --check` on all JS files + HTTP probe on `demo.html` | `demo.html` returned HTTP `200`; all **38 JS files** passed syntax validation |
| **Visual Browser Inspection** | Headless Microsoft Edge full-page render (`1440x3600`, `demo_live_v2.png`) | Verified dark theme, 8 KPI cards, 6 scenario cards, Freshness Rescue approval cards, overflow-free Market Price table, Coastal Karnataka OpenStreetMap Leaflet map, and Chart.js visualizations |

---

## 5. Challenges Resolved During Development
1. **Populated Mongoose Access Control (`shipmentAccess.js`):** `.populate('farmerId')` converted ObjectIds to populated documents, causing string equality checks to return `403`. Fixed by unwrapping `ref._id || ref`.
2. **ISO-8601 Offset Validation (`shipmentValidators.js`, `marketplaceController.js`):** Python `datetime.isoformat()` produces `+00:00` offsets rejected by Zod's default `.datetime()`. Updated to `.datetime({ offset: true })`.
3. **ES Module Relative Import Depth (`frontend/assets/js/pages/*.js`):** Page scripts nested 3 levels deep initially used `../../components/...` (`404`); corrected across page modules to `../../../components/...`.
4. **Leaflet Basemap `API KEY REQUIRED` Watermark (`map.js`):** Carto dark tiles (`basemaps.cartocdn.com`) returned watermarked `API KEY REQUIRED` images in browser renders. Switched `initShipmentMap` to standard OpenStreetMap tiles (`tile.openstreetmap.org`) styled with a dark CSS tile-pane filter.
5. **Market Price Table Horizontal Clipping (`demo.js`):** Long commodity names and multi-column headers overflowed inside the 2-column grid card; fixed via fixed table layout (`table-layout: fixed`), `white-space: nowrap` on prices, and condensed `Now (Prev)` / `Disc.` headers.

---

## 6. Trust Assumptions, Limitations & Repository Status
- **Persistence Mode:** Because `mongod` is not installed locally and Docker Desktop was stopped during development, `.env` runs with `USE_IN_MEMORY_DB=true` (`mongodb-memory-server`), so seeded/simulated state resets whenever the backend restarts. Persistent storage is configured via `docker-compose.yml` (`docker compose up -d mongodb`) or MongoDB Atlas.
- **Map & Network Dependency:** OpenStreetMap Leaflet tiles require internet access in the browser (offline fallback message renders when Leaflet is unavailable).
- **Hardware & Food-Safety Boundary:** Physical ESP32 hardware flashing (`iot/esp32/cold_sight_sensor.ino`) was not executed without attached hardware. All AI shelf-life outputs, buyer offers, rescue transactions, and INR price ranges are illustrative synthetic demonstrations and must never be used alone for food-safety certification or commercial transactions.
- **Git Repository Status:** Initial platform commit (`02529ce`) exists on `origin` (`https://github.com/Vismay1737/The-Rise.git`); the Demo Data & Simulation Engine, Freshness Rescue module, UI fixes, `COLD_SIGHT_PRD.txt`, and this updated report are currently local pending commit/push.
