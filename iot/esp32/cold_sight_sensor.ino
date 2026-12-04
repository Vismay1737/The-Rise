/**
 * COLD SIGHT — ESP32 Cold-Chain Edge Firmware
 * Hardware: ESP32 + DHT11 + UART GPS (TinyGPS++) + I2C SSD1306 OLED + 3 Status LEDs (Green/Yellow/Red)
 * Features:
 *   - Reads real DHT11 temperature & humidity + GPS coordinates
 *   - Displays Temp, Humidity, Connection/Buffer Status, and Shipment Risk on OLED
 *   - Drives status LEDs: Green (LOW), Yellow (MODERATE/HIGH), Red (CRITICAL)
 *   - Buffers readings offline in circular RAM queue when Wi-Fi/API drops and syncs batch on reconnect
 *   - Authenticated HTTP POST to /api/sensors/ingest and /api/sensors/ingest-batch
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <TinyGPSPlus.h>

// -------- Configuration (Replace before flashing; NEVER commit credentials) --------
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_BASE_URL = "http://192.168.1.100:5000";
const char* DEVICE_ID = "ESP32-DHT11-01";
const char* DEVICE_API_KEY = "YOUR_DEVICE_API_KEY";
const char* SHIPMENT_CODE = "CS-1001";

// -------- Pins --------
#define DHTPIN 4
#define DHTTYPE DHT11
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
#define DOOR_SENSOR_PIN 15

#define LED_GREEN_PIN 25
#define LED_YELLOW_PIN 26
#define LED_RED_PIN 27

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

const unsigned long SAMPLE_INTERVAL_MS = 15000;
const int MAX_OFFLINE_BUFFER = 40;

struct TelemetryPacket {
  float temperatureC;
  float humidityPct;
  bool doorOpen;
  bool hasGps;
  double lat;
  double lng;
  float speedKmh;
  unsigned long offsetSec;
};

DHT dht(DHTPIN, DHTTYPE);
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
TinyGPSPlus gps;
HardwareSerial gpsSerial(2);

TelemetryPacket offlineQueue[MAX_OFFLINE_BUFFER];
int queueCount = 0;
String currentRisk = "LOW";
String connStatus = "INIT";
unsigned long lastSampleMs = 0;

void updateStatusLeds(const String& risk) {
  digitalWrite(LED_GREEN_PIN, LOW);
  digitalWrite(LED_YELLOW_PIN, LOW);
  digitalWrite(LED_RED_PIN, LOW);

  if (risk == "CRITICAL") {
    digitalWrite(LED_RED_PIN, HIGH);
  } else if (risk == "HIGH" || risk == "MODERATE") {
    digitalWrite(LED_YELLOW_PIN, HIGH);
  } else {
    digitalWrite(LED_GREEN_PIN, HIGH);
  }
}

void renderOled(float tempC, float humPct, bool hasGps) {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  display.setCursor(0, 0);
  display.printf("COLD SIGHT [%s]", SHIPMENT_CODE);

  display.setCursor(0, 14);
  display.printf("Temp: %.1f C", tempC);

  display.setCursor(0, 25);
  display.printf("Hum : %.1f %%", humPct);

  display.setCursor(0, 37);
  display.printf("Net : %s (%dQ)", connStatus.c_str(), queueCount);

  display.setCursor(0, 49);
  display.printf("Risk: %s | %s", currentRisk.c_str(), hasGps ? "GPS OK" : "NO GPS");

  display.display();
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    connStatus = "ONLINE";
    return;
  }
  connStatus = "OFFLINE";
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 8000) {
    delay(400);
  }
  connStatus = (WiFi.status() == WL_CONNECTED) ? "ONLINE" : "OFFLINE";
}

void enqueueOffline(const TelemetryPacket& pkt) {
  if (queueCount < MAX_OFFLINE_BUFFER) {
    offlineQueue[queueCount++] = pkt;
  } else {
    // Circular shift if buffer full
    for (int i = 1; i < MAX_OFFLINE_BUFFER; i++) {
      offlineQueue[i - 1] = offlineQueue[i];
    }
    offlineQueue[MAX_OFFLINE_BUFFER - 1] = pkt;
  }
}

bool flushOfflineBuffer() {
  if (queueCount == 0 || WiFi.status() != WL_CONNECTED) return true;

  DynamicJsonDocument doc(8192);
  JsonArray arr = doc.createNestedArray("readings");
  for (int i = 0; i < queueCount; i++) {
    JsonObject obj = arr.createNestedObject();
    obj["deviceId"] = DEVICE_ID;
    obj["shipmentCode"] = SHIPMENT_CODE;
    obj["temperatureC"] = round(offlineQueue[i].temperatureC * 100.0) / 100.0;
    obj["humidityPct"] = round(offlineQueue[i].humidityPct * 100.0) / 100.0;
    obj["doorOpen"] = offlineQueue[i].doorOpen;
    obj["isSimulated"] = false;
    if (offlineQueue[i].hasGps) {
      obj["lat"] = offlineQueue[i].lat;
      obj["lng"] = offlineQueue[i].lng;
      obj["speedKmh"] = offlineQueue[i].speedKmh;
    }
  }

  String body;
  serializeJson(doc, body);

  HTTPClient http;
  http.begin(String(SERVER_BASE_URL) + "/api/sensors/ingest-batch");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", DEVICE_ID);
  http.addHeader("X-Device-Key", DEVICE_API_KEY);

  int code = http.POST(body);
  if (code == 200 || code == 201) {
    String resp = http.getString();
    DynamicJsonDocument respDoc(1024);
    if (deserializeJson(respDoc, resp) == DeserializationError::Ok) {
      const char* rl = respDoc["data"]["riskLevel"];
      if (rl) currentRisk = String(rl);
      updateStatusLeds(currentRisk);
    }
    queueCount = 0;
    connStatus = "SYNCED";
    http.end();
    return true;
  }
  http.end();
  return false;
}

bool postSinglePacket(const TelemetryPacket& pkt) {
  StaticJsonDocument<512> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["shipmentCode"] = SHIPMENT_CODE;
  doc["temperatureC"] = round(pkt.temperatureC * 100.0) / 100.0;
  doc["humidityPct"] = round(pkt.humidityPct * 100.0) / 100.0;
  doc["doorOpen"] = pkt.doorOpen;
  doc["isSimulated"] = false;
  if (pkt.hasGps) {
    doc["lat"] = pkt.lat;
    doc["lng"] = pkt.lng;
    doc["speedKmh"] = pkt.speedKmh;
  }

  String body;
  serializeJson(doc, body);

  HTTPClient http;
  http.begin(String(SERVER_BASE_URL) + "/api/sensors/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", DEVICE_ID);
  http.addHeader("X-Device-Key", DEVICE_API_KEY);

  int code = http.POST(body);
  if (code == 200 || code == 201) {
    String resp = http.getString();
    DynamicJsonDocument respDoc(1024);
    if (deserializeJson(respDoc, resp) == DeserializationError::Ok) {
      const char* rl = respDoc["data"]["riskLevel"];
      if (rl) currentRisk = String(rl);
      updateStatusLeds(currentRisk);
    }
    connStatus = "ONLINE";
    http.end();
    return true;
  }
  connStatus = "ERR:" + String(code);
  http.end();
  return false;
}

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(9600, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  pinMode(DOOR_SENSOR_PIN, INPUT_PULLUP);
  pinMode(LED_GREEN_PIN, OUTPUT);
  pinMode(LED_YELLOW_PIN, OUTPUT);
  pinMode(LED_RED_PIN, OUTPUT);
  updateStatusLeds("LOW");

  dht.begin();
  Wire.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.display();

  connectWiFi();
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (millis() - lastSampleMs < SAMPLE_INTERVAL_MS) {
    delay(150);
    return;
  }
  lastSampleMs = millis();

  float tempC = dht.readTemperature();
  float humPct = dht.readHumidity();
  if (isnan(tempC) || isnan(humPct)) {
    Serial.println("[DHT11] Read failed; retaining buffer and retrying next interval.");
    return;
  }

  TelemetryPacket pkt;
  pkt.temperatureC = tempC;
  pkt.humidityPct = humPct;
  pkt.doorOpen = (digitalRead(DOOR_SENSOR_PIN) == HIGH);
  pkt.hasGps = gps.location.isValid();
  pkt.lat = pkt.hasGps ? gps.location.lat() : 0.0;
  pkt.lng = pkt.hasGps ? gps.location.lng() : 0.0;
  pkt.speedKmh = gps.speed.isValid() ? gps.speed.kmph() : 0.0;
  pkt.offsetSec = millis() / 1000;

  connectWiFi();
  if (WiFi.status() == WL_CONNECTED) {
    if (queueCount > 0) {
      enqueueOffline(pkt);
      flushOfflineBuffer();
    } else if (!postSinglePacket(pkt)) {
      enqueueOffline(pkt);
    }
  } else {
    enqueueOffline(pkt);
  }

  renderOled(tempC, humPct, pkt.hasGps);
}
