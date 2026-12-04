const mongoose = require('mongoose');

const LOCATION_SOURCES = ['GPS_MEASURED', 'GPS_SIMULATED', 'ROUTE_INTERPOLATED'];

const shipmentLocationSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    speedKmh: { type: Number, default: 0, min: 0 },
    heading: { type: Number, default: 0, min: 0, max: 360 },
    locationSource: { type: String, enum: LOCATION_SOURCES, required: true },
    isDemoData: { type: Boolean, default: false, index: true },
    delayMinutes: { type: Number, default: 0, min: 0 },
    recordedAt: { type: Date, required: true }
  },
  { timestamps: true }
);

shipmentLocationSchema.index({ shipmentId: 1, recordedAt: -1 });

module.exports = {
  ShipmentLocation: mongoose.model('ShipmentLocation', shipmentLocationSchema),
  LOCATION_SOURCES
};
