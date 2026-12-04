const mongoose = require('mongoose');

const SHIPMENT_STATUSES = [
  'created',
  'in_transit',
  'delayed',
  'rescue_recommended',
  'rescued_demo',
  'storage_requested',
  'at_storage',
  'completed',
  'cancelled'
];
const MONITORING_MODES = ['iot', 'sensorless'];
const RISK_LEVELS = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL', 'UNKNOWN'];

const geoPointSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 }
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    shipmentCode: { type: String, required: true, unique: true, trim: true },
    commodityProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommodityProfile', required: true },
    commodityName: { type: String, required: true, trim: true },
    variety: { type: String, trim: true, default: 'Standard' },
    quantity: { type: Number, required: true, min: 0.1 },
    unit: { type: String, required: true, trim: true, default: 'kg' },
    origin: { type: geoPointSchema, required: true },
    destination: { type: geoPointSchema, required: true },
    dispatchAt: { type: Date, required: true },
    expectedArrivalAt: { type: Date, required: true },
    actualArrivalAt: { type: Date, default: null },
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    transporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    monitoringMode: { type: String, enum: MONITORING_MODES, required: true, default: 'iot' },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'IoTDevice', default: null },
    storageConfig: {
      targetTempC: { type: Number, required: true },
      targetHumidityPct: { type: Number, default: null },
      coolingUnitType: { type: String, default: 'Refrigerated Truck' }
    },
    baselinePricePerUnit: { type: Number, default: 2.0, min: 0 },
    currency: { type: String, default: 'USD' },
    status: { type: String, enum: SHIPMENT_STATUSES, default: 'created' },
    delayMinutes: { type: Number, default: 0, min: 0 },
    currentRiskLevel: { type: String, enum: RISK_LEVELS, default: 'UNKNOWN' },
    latestRemainingShelfLifeHours: { type: Number, default: null },
    isDemoData: { type: Boolean, default: false, index: true },
    demoScenarioTag: { type: String, default: '' },
    rescueEligible: { type: Boolean, default: false },
    recommendedRescueBuyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'DemoBuyer', default: null },
    notes: { type: String, maxlength: 1000, default: '' }
  },
  { timestamps: true }
);

shipmentSchema.index({ farmerId: 1, status: 1 });
shipmentSchema.index({ transporterId: 1, status: 1 });
shipmentSchema.index({ status: 1, currentRiskLevel: 1 });

module.exports = {
  Shipment: mongoose.model('Shipment', shipmentSchema),
  SHIPMENT_STATUSES,
  MONITORING_MODES,
  RISK_LEVELS
};
