# COLD SIGHT ESP32 Sensor Node Setup

## Hardware Wiring
- **ESP32 DevKit v1**
- **DHT22** Data -> `GPIO 4` (with 10kΩ pull-up to 3.3V)
- **Optional DS18B20** Data -> `GPIO 5` (with 4.7kΩ pull-up to 3.3V; uncomment `OneWire` blocks in `cold_sight_sensor.ino`)
- **Optional Door Reed Switch** -> `GPIO 15` to `GND` (`INPUT_PULLUP`; open circuit = `doorOpen: true`)

## Arduino IDE / PlatformIO Libraries
- `DHT sensor library` (Adafruit)
- `Adafruit Unified Sensor`
- `ArduinoJson` (v6/v7)
- Optional: `OneWire`, `DallasTemperature`

## Provisioning Steps
1. Register the physical device via `POST /api/devices` (or Admin/Monitoring UI) with `isSimulatedDevice: false`.
2. Copy the generated `deviceId` and `apiKey` into `cold_sight_sensor.ino`.
3. Set `SERVER_INGEST_URL` to your Express backend's reachable LAN/HTTPS URL.
4. Flash the ESP32 and monitor Serial at `115200` baud.
