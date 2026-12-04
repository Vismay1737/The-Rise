# COLD SIGHT
### AI-Powered Intelligent Cold-Chain Management System
**Tagline:** *See the Risk. Save the Freshness.*

COLD SIGHT is an end-to-end cold-chain monitoring, predictive shelf-life estimation, logistics intelligence, cold-storage marketplace, and tamper-evident traceability platform designed to reduce post-harvest food losses.

---

## Core Capabilities
- **Dual Operating Modes:**
  - **IoT Mode:** Authenticated HTTP telemetry ingestion from ESP32 (`DHT22`, optional `DS18B20`, optional door-open sensor, GPS) or the Python IoT Simulator (`iot/simulator/sensor_simulator.py`). All simulated readings are explicitly labelled `IOT_SIMULATED`.
  - **Sensorless Mode:** Estimates cargo thermal exposure from GPS/route progress, delays, and external weather (`Open-Meteo` with clearly labelled `SIMULATED_FALLBACK` when offline). External weather is never presented as internal cargo temperature.
- **Physics-Based AI & Decision Support (Python FastAPI):**
  - Hybrid **Q10 + Arrhenius** commodity-specific shelf-life degradation (`Tomato`, `Banana`, `Mango`, `Leafy Vegetables`, `Fresh Fish`, `Chilled Pasteurized Milk`).
  - Uncertainty intervals (`lower`–`upper` hours), confidence ratings, and multi-tier Spoilage Risk Engine (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`) strictly separated from food-safety certification.
  - **Value of Information (VoI)** inspection prioritization, **Estimated Cooler Health** recovery diagnostics, **Freshness-First Route Comparison**, and **Dynamic Pricing** suggestions (`isCommercialEstimateOnly: true`).
  - Optional Scikit-learn correction layer (`ENABLE_EXPERIMENTAL_ML=false` by default) trained on an explicitly labelled synthetic dataset (`ai-service/app/data/synthetic_spoilage_data.csv`).
- **Tamper-Evident Records & Trust Reports:**
  - Append-only `ShipmentEvent` chain using canonical JSON serialization, **SHA-256** hash chaining, and **Ed25519** digital signatures.
- **Role-Based Access Control (RBAC):** Backend-enforced permissions for `farmer`, `transporter`, `warehouse_operator`, and `admin`.
- **Cold-Storage Rental Marketplace:** Search/filter facilities by city, commodity, and capacity; submit and approve/reject storage bookings with capacity tracking.

---

## Tech Stack
- **Frontend:** HTML5, CSS3, Modular ES6 JavaScript, Chart.js 4, Leaflet.js 1.9
- **Main Backend:** Node.js, Express.js, MongoDB, Mongoose, JWT, bcryptjs, Zod, native `node:crypto` (SHA-256 + Ed25519)
- **AI/ML Service:** Python 3.13, FastAPI, NumPy, Pandas, SciPy, Scikit-learn, Pydantic
- **IoT:** ESP32 (`ArduinoJson`, `DHT`, optional `OneWire`/`DallasTemperature`) & Python Telemetry Simulator

---

## Installation & Setup

### 1. Prerequisites
- **Node.js** >= 20 (tested on `v24.14.0`)
- **Python** >= 3.11 (tested on `3.13.14`)
- **MongoDB** (Docker `docker compose up -d mongodb`, local `mongod`, or MongoDB Atlas URI; for ephemeral local demos without MongoDB installed, set `USE_IN_MEMORY_DB=true` in `.env`)

### 2. Environment Configuration
```bash
cp .env.example .env
node scripts/generate_keys.js --write
```
Edit `.env` to set `JWT_SECRET`, `AI_SERVICE_KEY`, and `MONGODB_URI` (or `USE_IN_MEMORY_DB=true` for ephemeral dev mode).

### 3. Start AI Service (`ai-service/`)
```bash
cd ai-service
python -m venv .venv
.\.venv\Scripts\activate      # Windows
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 4. Start Main Backend (`backend/`)
```bash
cd backend
npm install
npm start
```
On startup in dev mode (`SEED_DEMO_ON_START` != `false`), `seedDemoData()` populates illustrative commodity profiles, 4 demo accounts, 2 cold-storage facilities, and 3 end-to-end demonstration scenarios (`CS-1001` Tomato, `CS-1002` Fresh Fish, `CS-1003` Chilled Pasteurized Milk).

### 5. Start Frontend (`frontend/`)
```bash
cd frontend
..\ai-service\.venv\Scripts\python.exe -m http.server 3000 --bind 127.0.0.1
```
Open `http://127.0.0.1:3000/login.html`.

### Demo Accounts (Seeded Password: `ColdSightDemo#2026`)
- **Farmer:** `farmer@coldsight.demo`
- **Transporter:** `transporter@coldsight.demo`
- **Warehouse Operator:** `warehouse@coldsight.demo`
- **Administrator:** `admin@coldsight.demo`

### 6. Run IoT Telemetry Simulator (`iot/simulator/`)
```bash
pip install -r iot/simulator/requirements.txt
python iot/simulator/sensor_simulator.py --shipment CS-1001 --device-id ESP32-SIM-TOMATO-01 --device-key demo-sim-device-key-2026
```

---

## Testing
- **Backend Integration & Security Suite:**
  ```bash
  cd backend
  npm test
  ```
- **AI Service Suite:**
  ```bash
  cd ai-service
  .\.venv\Scripts\pytest.exe -v
  ```

---

## Limitations & Responsible Use
- Default commodity parameters are **illustrative** and must be calibrated against validated food-science data before production deployment.
- **Food Safety:** AI shelf-life and spoilage risk outputs estimate *quality degradation* only and must never be used alone to certify food safety.
- **Cryptographic Records:** SHA-256 hash chaining and Ed25519 signatures detect post-hoc database alteration; they rely on private signing key security and truthful edge sensor inputs.
- **Experimental ML:** Disabled by default; synthetic training data does not demonstrate real-world accuracy.
