/**
 * COLD SIGHT — ESP32 Cold-Chain Telemetry Firmware
 * Hardware: ESP32 + DHT22 + optional DS18B20 + optional Door Reed Switch
 * Protocol: Authenticated HTTP POST to /api/sensors/ingest
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// Optional DS18B20 support (uncomment if DS18B20 probe is wired)
// #include <OneWire.h>
// #include <DallasTemperature.h>

// -------- Configuration (Replace before flashing; do not commit credentials) --------
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_INGEST_URL = "http://192.168.1.100:5000/api/sensors/ingest";
const char* DEVICE_ID = "ESP32-REEFER-01";
const char* DEVICE_API_KEY = "YOUR_DEVICE_API_KEY";
const char* SHIPMENT_CODE = "CS-1001";

// -------- Pins --------
#define DHTPIN 4
#define DHTTYPE DHT22
#define DOOR_SENSOR_PIN 15  // Reed switch to GND with INPUT_PULLUP (LOW = closed, HIGH = open)
// #define ONE_WIRE_BUS 5   // Optional DS18B20 data pin

const unsigned long SAMPLE_INTERVAL_MS = 15000;

DHT dht(DHTPIN, DHTTYPE);
// OneWire oneWire(ONE_WIRE_BUS);
// DallasTemperature ds18b20(&oneWire);

unsigned long lastSendMs = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected." : " timeout.");
}

void setup() {
  Serial.begin(115200);
  pinMode(DOOR_SENSOR_PIN, INPUT_PULLUP);
  dht.begin();
  // ds18b20.begin();
  connectWiFi();
}

void loop() {
  if (millis() - lastSendMs < SAMPLE_INTERVAL_MS) {
    delay(200);
    return;
  }
  lastSendMs = millis();

  connectWiFi();
  if (WiFi.status() != WL_CONNECTED) return;

  float tempC = dht.readTemperature();
  float humidityPct = dht.readHumidity();
  if (isnan(tempC) || isnan(humidityPct)) {
    Serial.println("DHT22 read failed; skipping sample.");
    return;
  }

  bool doorOpen = (digitalRead(DOOR_SENSOR_PIN) == HIGH);

  // Optional DS18B20 probe temperature:
  // ds18b20.requestTemperatures();
  // float probeTempC = ds18b20.getTempCByIndex(0);

  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["shipmentCode"] = SHIPMENT_CODE;
  doc["temperatureC"] = round(tempC * 100.0) / 100.0;
  doc["humidityPct"] = round(humidityPct * 100.0) / 100.0;
  doc["doorOpen"] = doorOpen;
  doc["isSimulated"] = false;

  String body;
  serializeJson(doc, body);

  HTTPClient http;
  http.begin(SERVER_INGEST_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", DEVICE_ID);
  http.addHeader("X-Device-Key", DEVICE_API_KEY);

  int statusCode = http.POST(body);
  String response = http.getString();
  Serial.printf("[Ingest] HTTP %d: %s\n", statusCode, response.c_str());
  http.end();
}
