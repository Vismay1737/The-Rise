from fastapi.testclient import TestClient
from app.core.config import get_settings
from app.main import app


client = TestClient(app)


def _headers():
    key = get_settings().ai_service_key
    return {"X-Service-Key": key} if key else {}


TOMATO = {
    "name": "Tomato",
    "category": "fruit",
    "recommendedTempMinC": 10.0,
    "recommendedTempMaxC": 13.0,
    "recommendedHumidityMinPct": 85.0,
    "recommendedHumidityMaxPct": 95.0,
    "humidityApplicable": True,
    "baselineShelfLifeHours": 240.0,
    "referenceTempC": 12.0,
    "q10Factor": 2.1,
    "activationEnergyJmol": 54000.0,
    "humiditySensitivity": 0.4,
    "warningTempC": 15.0,
    "criticalTempC": 20.0,
    "maxExcursionMinutes": 60.0,
}

FRESH_FISH = {
    "name": "Fresh Fish",
    "category": "fish",
    "recommendedTempMinC": 0.0,
    "recommendedTempMaxC": 2.0,
    "humidityApplicable": False,
    "baselineShelfLifeHours": 72.0,
    "referenceTempC": 1.0,
    "q10Factor": 3.0,
    "activationEnergyJmol": 75000.0,
    "humiditySensitivity": 0.1,
    "warningTempC": 4.0,
    "criticalTempC": 8.0,
    "maxExcursionMinutes": 20.0,
}


def test_shelf_life_warmer_degrades_faster():
    cool_payload = {
        "shipmentCode": "CS-T1",
        "commodity": TOMATO,
        "monitoringMode": "iot",
        "dataSource": "IOT_SIMULATED",
        "readings": [
            {"temperatureC": 11.5, "humidityPct": 90, "doorOpen": False, "recordedAt": "2026-12-01T00:00:00Z"},
            {"temperatureC": 12.0, "humidityPct": 90, "doorOpen": False, "recordedAt": "2026-12-01T06:00:00Z"},
            {"temperatureC": 12.0, "humidityPct": 89, "doorOpen": False, "recordedAt": "2026-12-01T12:00:00Z"},
        ],
    }
    hot_payload = {
        "shipmentCode": "CS-T2",
        "commodity": TOMATO,
        "monitoringMode": "iot",
        "dataSource": "IOT_SIMULATED",
        "readings": [
            {"temperatureC": 22.0, "humidityPct": 70, "doorOpen": True, "recordedAt": "2026-12-01T00:00:00Z"},
            {"temperatureC": 24.0, "humidityPct": 68, "doorOpen": True, "recordedAt": "2026-12-01T06:00:00Z"},
            {"temperatureC": 23.0, "humidityPct": 70, "doorOpen": False, "recordedAt": "2026-12-01T12:00:00Z"},
        ],
    }

    r_cool = client.post("/predict/shelf-life", json=cool_payload, headers=_headers())
    r_hot = client.post("/predict/shelf-life", json=hot_payload, headers=_headers())
    assert r_cool.status_code == 200
    assert r_hot.status_code == 200
    assert r_hot.json()["remainingShelfLifeHours"] < r_cool.json()["remainingShelfLifeHours"]
    assert r_hot.json()["spoilageRisk"] in ("HIGH", "CRITICAL")
    assert "Do NOT use AI freshness predictions alone" in r_hot.json()["foodSafetyDisclaimer"]


def test_commodity_profiles_differ_for_fish_vs_tomato():
    base = {
        "monitoringMode": "iot",
        "dataSource": "IOT_SIMULATED",
        "readings": [
            {"temperatureC": 10.0, "recordedAt": "2026-12-01T00:00:00Z"},
            {"temperatureC": 11.0, "recordedAt": "2026-12-01T06:00:00Z"},
        ],
    }
    r_tom = client.post(
        "/predict/shelf-life",
        json={**base, "shipmentCode": "CS-TOM", "commodity": TOMATO},
        headers=_headers(),
    )
    r_fish = client.post(
        "/predict/shelf-life",
        json={**base, "shipmentCode": "CS-FISH", "commodity": FRESH_FISH},
        headers=_headers(),
    )
    assert r_tom.status_code == 200 and r_fish.status_code == 200
    assert r_fish.json()["remainingShelfLifeHours"] < r_tom.json()["remainingShelfLifeHours"]
    assert r_fish.json()["spoilageRisk"] in ("HIGH", "CRITICAL")


def test_sensorless_uncertainty_and_voi():
    payload = {
        "shipmentCode": "CS-SL",
        "commodity": FRESH_FISH,
        "monitoringMode": "sensorless",
        "dataSource": "EXTERNAL_ESTIMATE",
        "delayHours": 3.0,
        "environmentalEstimates": [
            {"ambientTempC": 32.0, "estimatedCargoExposureTempC": 9.5, "recordedAt": "2026-12-01T00:00:00Z"},
            {"ambientTempC": 33.0, "estimatedCargoExposureTempC": 10.5, "recordedAt": "2026-12-01T04:00:00Z"},
        ],
    }
    rec = client.post("/predict/recommendations", json=payload, headers=_headers())
    assert rec.status_code == 200
    data = rec.json()
    assert data["voiAnalysis"]["inspectionPriority"] == "HIGH"
    assert data["coolerHealth"]["status"] == "UNKNOWN"
    assert data["coolerHealth"]["isEstimatedIndicator"] is True


def test_route_comparison_and_dynamic_pricing():
    route_res = client.post(
        "/predict/route-comparison",
        json={
            "shipmentCode": "CS-RT",
            "commodity": TOMATO,
            "remainingShelfLifeHours": 80.0,
            "routes": [
                {
                    "routeName": "Short Highway (Hot Delay)",
                    "distanceKm": 220,
                    "durationHours": 4.0,
                    "expectedDelayHours": 3.5,
                    "estimatedCargoTempC": 21.0,
                    "isSimulated": True,
                },
                {
                    "routeName": "Cooler Express Corridor",
                    "distanceKm": 250,
                    "durationHours": 4.5,
                    "expectedDelayHours": 0.2,
                    "estimatedCargoTempC": 12.0,
                    "isSimulated": True,
                },
            ],
        },
        headers=_headers(),
    )
    assert route_res.status_code == 200
    assert route_res.json()["recommendedRoute"] == "Cooler Express Corridor"

    price_res = client.post(
        "/predict/dynamic-price",
        json={
            "shipmentCode": "CS-RT",
            "commodityName": "Tomato",
            "originalPricePerUnit": 3.0,
            "marketReferencePrice": 3.2,
            "initialShelfLifeHours": 240.0,
            "remainingShelfLifeHours": 42.0,
            "spoilageRisk": "HIGH",
        },
        headers=_headers(),
    )
    assert price_res.status_code == 200
    assert price_res.json()["isCommercialEstimateOnly"] is True
    assert price_res.json()["estimatedDiscountPct"] > 0


def test_data_quality_degrades_confidence_on_spikes_stale_and_offline():
    bad_payload = {
        "shipmentCode": "CS-DQ1",
        "commodity": TOMATO,
        "monitoringMode": "iot",
        "dataSource": "IOT_SIMULATED",
        "deviceStatus": "offline",
        "gpsSignalLost": True,
        "nowIso": "2026-12-04T15:00:00Z",
        "readings": [
            {"temperatureC": 10.0, "humidityPct": 85, "recordedAt": "2026-12-04T12:00:00Z"},
            {"temperatureC": 21.0, "humidityPct": 86, "recordedAt": "2026-12-04T12:02:00Z"},
        ],
    }
    res = client.post("/predict/shelf-life", json=bad_payload, headers=_headers())
    assert res.status_code == 200
    body = res.json()
    assert body["confidence"] == "LOW"
    assert body["spoilageProbabilityPct"] > 0
    assert body["freshnessTrend"] in ("STABLE", "GRADUAL_DECLINE", "ACCELERATED_DECAY", "CRITICAL_DROP")
    dq = body["dataQuality"]
    assert dq["grade"] == "POOR"
    assert dq["staleTelemetry"] is True
    assert dq["gpsDisconnected"] is True
    assert dq["sensorOffline"] is True
    assert dq["hasSpikes"] is True
    assert dq["recommendManualInspection"] is True

