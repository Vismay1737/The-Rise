# COLD SIGHT — Database Schema (MongoDB + Mongoose)

COLD SIGHT defines 15 Mongoose models in `backend/src/models/`:

1. **User** (`User.js`) — Account credentials (`passwordHash` excluded by default), RBAC `role`, `isActive`, `lastLoginAt`. Unique index on `email`.
2. **CommodityProfile** (`CommodityProfile.js`) — Commodity thermal/humidity bounds, `baselineShelfLifeHours`, `referenceTempC`, `q10Factor`, `activationEnergyJmol`, `excursionThresholds`, `isIllustrativeDefault`. Unique `{name, variety}`.
3. **IoTDevice** (`IoTDevice.js`) — `deviceId`, SHA-256 `apiKeyHash`, hardware type, `isSimulatedDevice`, `assignedShipmentId`, `status`, `lastSeenAt`.
4. **Shipment** (`Shipment.js`) — `shipmentCode`, `commodityProfileId`, `origin`/`destination` GeoPoints, `monitoringMode`, `storageConfig`, `status`, `currentRiskLevel`, `latestRemainingShelfLifeHours`.
5. **SensorReading** (`SensorReading.js`) — Timestamped `temperatureC`, `secondaryTempC`, `humidityPct`, `doorOpen`, `batteryPct`, `dataSource` (`IOT_MEASURED` | `IOT_SIMULATED`). Indexed `{shipmentId, recordedAt: -1}`.
6. **EnvironmentalReading** (`EnvironmentalReading.js`) — External `ambientTempC`, `estimatedCargoExposureTempC`, `trafficDelayMinutes`, `dataSource` (`EXTERNAL_ESTIMATE` | `SIMULATED_FALLBACK`).
7. **ShipmentLocation** (`ShipmentLocation.js`) — `lat`, `lng`, `speedKmh`, `locationSource`.
8. **Alert** (`Alert.js`) — Excursion, prolonged excursion, door-open, humidity, and spoilage alerts with acknowledgement metadata.
9. **Prediction** (`Prediction.js`) — Shelf-life forecast, uncertainty interval, confidence, risk level, exposure summary, and `foodSafetyDisclaimer`.
10. **Recommendation** (`Recommendation.js`) — Corrective action, VoI inspection analysis, and estimated cooler-health indicator.
11. **ShipmentEvent** (`ShipmentEvent.js`) — Append-only hash-chained (`previousEventHash`, `currentEventHash`) and Ed25519-signed traceability ledger. Unique `{shipmentId, sequenceNumber}`.
12. **ColdStorageFacility** (`ColdStorageFacility.js`) — Facility location, supported commodities, storage type, temperature range, total/available capacity (MT), rate.
13. **StorageRequest** (`StorageRequest.js`) — Farmer booking requests linked to facilities and shipments.
14. **PriceRecommendation** (`PriceRecommendation.js`) — Suggested commercial price range, discount %, urgency, `isCommercialEstimateOnly: true`.
15. **AuditLog** (`AuditLog.js`) — Security audit trail of auth, RBAC changes, shipments, marketplace, and verification checks.
