const mongoose = require('mongoose');

const ALERT_TYPES = [
  'TEMP_EXCURSION',
  'PROLONGED_EXCURSION',
  'HUMIDITY_DEVIATION',
  'DOOR_OPEN',
  'SENSOR_OFFLINE',
  'HIGH_SPOILAGE_RISK',
  'COOLER_INSTABILITY',
  'HIGH_UNCERTAINTY'
];
const ALERT_SEVERITIES = ['INFO', 'WARNING', 'HIGH', 'CRITICAL'];

const alertSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    type: { type: String, enum: ALERT_TYPES, required: true },
    severity: { type: String, enum: ALERT_SEVERITIES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    triggerValue: { type: Number, default: null },
    thresholdValue: { type: Number, default: null },
    dataSource: { type: String, default: 'SYSTEM' },
    isDemoData: { type: Boolean, default: false, index: true },
    acknowledged: { type: Boolean, default: false },
    acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    acknowledgedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

alertSchema.index({ shipmentId: 1, acknowledged: 1, createdAt: -1 });
alertSchema.index({ severity: 1, createdAt: -1 });

module.exports = {
  Alert: mongoose.model('Alert', alertSchema),
  ALERT_TYPES,
  ALERT_SEVERITIES
};
