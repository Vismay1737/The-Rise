const mongoose = require('mongoose');

const HARDWARE_TYPES = [
  'ESP32_DHT11',
  'ESP32_DHT11_GPS_OLED',
  'ESP32_DHT22',
  'ESP32_DHT22_DS18B20',
  'SIMULATOR'
];
const DEVICE_STATUSES = ['online', 'offline', 'maintenance'];

const iotDeviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    apiKeyHash: { type: String, required: true, select: false },
    hardwareType: { type: String, enum: HARDWARE_TYPES, default: 'ESP32_DHT22' },
    supportsDoorSensor: { type: Boolean, default: true },
    supportsGps: { type: Boolean, default: true },
    isSimulatedDevice: { type: Boolean, default: false },
    isDemoData: { type: Boolean, default: false, index: true },
    assignedShipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', default: null },
    status: { type: String, enum: DEVICE_STATUSES, default: 'offline' },
    lastSeenAt: { type: Date, default: null },
    firmwareVersion: { type: String, default: '1.0.0' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

iotDeviceSchema.index({ assignedShipmentId: 1, status: 1 });

module.exports = {
  IoTDevice: mongoose.model('IoTDevice', iotDeviceSchema),
  HARDWARE_TYPES,
  DEVICE_STATUSES
};
