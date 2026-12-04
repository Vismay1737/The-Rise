# COLD SIGHT — API Documentation

Base URL (Backend): `http://127.0.0.1:5000`  
Base URL (AI Service): `http://127.0.0.1:8000` (interactive OpenAPI at `/docs`)

## Express REST Endpoints

### Health
- `GET /api/health` — Backend, MongoDB, and AI service connectivity status.

### Authentication & Users
- `POST /api/auth/register` — Register `farmer`, `transporter`, or `warehouse_operator`.
- `POST /api/auth/login` — Returns JWT token and user profile.
- `POST /api/auth/logout` — Logs audit event.
- `GET /api/auth/me` — Current authenticated user.
- `PATCH /api/auth/profile` — Update own name/organization/phone.
- `GET /api/users` *(admin)*, `GET /api/users/transporters` *(farmer, admin)*, `PATCH /api/users/:id/role` *(admin)*, `PATCH /api/users/:id/status` *(admin)*.

### Commodities
- `GET /api/commodities`, `GET /api/commodities/:id`
- `POST /api/commodities` *(admin)*, `PATCH /api/commodities/:id` *(admin)*

### Shipments, Monitoring & Traceability
- `POST /api/shipments` *(farmer, admin)*, `GET /api/shipments` *(role-scoped)*, `GET /api/shipments/:id`, `PATCH /api/shipments/:id`
- `POST /api/shipments/:id/location`, `GET /api/shipments/:id/timeline`
- `GET /api/shipments/:id/readings`, `GET /api/shipments/:id/environment`, `POST /api/shipments/:id/environment/refresh`
- `GET /api/shipments/:id/predictions`, `GET /api/shipments/:id/recommendations`, `GET /api/shipments/:id/cooler-health`, `GET /api/shipments/:id/voi`, `GET /api/shipments/:id/pricing`
- `GET /api/shipments/:id/records`, `POST /api/shipments/:id/records/verify`, `GET /api/shipments/:id/trust-report`

### IoT Devices & Telemetry
- `GET /api/devices`, `POST /api/devices` *(farmer, admin)*
- `POST /api/sensors/ingest` *(headers: `X-Device-Id`, `X-Device-Key`)*

### Intelligence, Alerts, Marketplace & Analytics
- `POST /api/predictions`, `POST /api/routes/compare`, `POST /api/pricing/recommend`
- `GET /api/alerts`, `PATCH /api/alerts/:id/acknowledge`
- `GET /api/storage`, `POST /api/storage` *(warehouse_operator, admin)*, `GET /api/storage/:id`, `PATCH /api/storage/:id`
- `POST /api/storage/:id/requests` *(farmer, admin)*, `GET /api/storage/requests`, `PATCH /api/storage/requests/:requestId`
- `GET /api/analytics/dashboard`, `GET /api/analytics/shipments`, `GET /api/analytics/export?format=csv|json`
- `GET /api/admin/audit-logs` *(admin)*, `GET /api/admin/health` *(admin)*

## FastAPI AI Service Endpoints (`X-Service-Key`)
- `GET /health`
- `POST /predict/exposure`
- `POST /predict/shelf-life`
- `POST /predict/spoilage-risk`
- `POST /predict/recommendations`
- `POST /predict/route-comparison`
- `POST /predict/dynamic-price`
