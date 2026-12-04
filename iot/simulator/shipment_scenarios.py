"""
COLD SIGHT — Deterministic Shipment Scenario Definitions for IoT Simulator
"""
from gps_simulator import COASTAL_WAYPOINTS

DEMO_SHIPMENT_SCENARIOS = {
    "CS-1001": {
        "name": "Scenario 1: Normal Tomato Shipment",
        "deviceId": "ESP32-DEMO-001",
        "sensorType": "ESP32_SHT31",
        "commodity": "Tomato",
        "targetTempC": 8.0,
        "targetHumidityPct": 85.0,
        "origin": COASTAL_WAYPOINTS["PUTTUR"],
        "destination": COASTAL_WAYPOINTS["MANGALURU"],
        "mode": "stable",
    },
    "CS-1002": {
        "name": "Scenario 2: Fresh Fish Critical Excursion",
        "deviceId": "ESP32-DEMO-002",
        "sensorType": "ESP32_DS18B20",
        "commodity": "Fresh Fish",
        "targetTempC": 1.0,
        "targetHumidityPct": 90.0,
        "origin": COASTAL_WAYPOINTS["KUNDAPURA"],
        "destination": COASTAL_WAYPOINTS["MANGALURU"],
        "mode": "excursion",
    },
    "CS-1003": {
        "name": "Scenario 3: Mangoes Freshness Rescue",
        "deviceId": "ESP32-DEMO-003",
        "sensorType": "ESP32_SHT31",
        "commodity": "Mango",
        "targetTempC": 12.0,
        "targetHumidityPct": 82.0,
        "origin": COASTAL_WAYPOINTS["UDUPI"],
        "destination": COASTAL_WAYPOINTS["MANGALURU"],
        "mode": "gradual_rise",
    },
    "CS-1005": {
        "name": "Scenario 5: Leafy Vegetables Recovery",
        "deviceId": "ESP32-DEMO-005",
        "sensorType": "ESP32_SHT31",
        "commodity": "Leafy Vegetables",
        "targetTempC": 1.0,
        "targetHumidityPct": 95.0,
        "origin": COASTAL_WAYPOINTS["BANTWAL"],
        "destination": COASTAL_WAYPOINTS["MANGALURU"],
        "mode": "recovery",
    },
    "CS-1006": {
        "name": "Scenario 6: Chilled Milk Storage Allocation",
        "deviceId": "ESP32-DEMO-006",
        "sensorType": "ESP32_DS18B20",
        "commodity": "Chilled Pasteurized Milk",
        "targetTempC": 3.0,
        "targetHumidityPct": 80.0,
        "origin": COASTAL_WAYPOINTS["MANIPAL"],
        "destination": COASTAL_WAYPOINTS["UDUPI"],
        "mode": "gradual_rise",
    },
}
