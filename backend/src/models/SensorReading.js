const mongoose = require('mongoose');

const SENSOR_SOURCES = ['IOT_MEASURED', 'IOT_SIMULATED'];

const sensorReadingSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'IoTDevice', required: true },
    temperatureC: { type: Number, required: true, min: -60, max: 80 },
    secondaryTempC: { type: Number, default: null, min: -60, max: 80 },
    humidityPct: { type: Number, default: null, min: 0, max: 100 },
    doorOpen: { type: Boolean, default: null },
    batteryPct: { type: Number, default: null, min: 0, max: 100 },
    recordedAt: { type: Date, required: true },
    ingestedAt: { type: Date, default: Date.now },
    dataSource: { type: String, enum: SENSOR_SOURCES, required: true },
    sensorType: { type: String, default: 'ESP32_SHT31' },
    isDemoData: { type: Boolean, default: false, index: true },
    isValid: { type: Boolean, default: true },
    validationNotes: { type: String, default: '' }
  },
  { timestamps: true }
);

sensorReadingSchema.index({ shipmentId: 1, recordedAt: -1 });
sensorReadingSchema.index({ deviceId: 1, recordedAt: -1 });

module.exports = {
  SensorReading: mongoose.model('SensorReading', sensorReadingSchema),
  SENSOR_SOURCES
};
