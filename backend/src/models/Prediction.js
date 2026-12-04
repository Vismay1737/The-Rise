const mongoose = require('mongoose');

const predictionSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    commodityName: { type: String, required: true },
    modelType: { type: String, required: true },
    dataSource: { type: String, required: true },
    isDemoData: { type: Boolean, default: false, index: true },
    initialShelfLifeHours: { type: Number, required: true },
    remainingShelfLifeHours: { type: Number, required: true },
    qualityDegradationPct: { type: Number, required: true, min: 0, max: 100 },
    spoilageProbabilityPct: { type: Number, min: 0, max: 100, default: 15 },
    spoilageRisk: { type: String, enum: ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'], required: true },
    freshnessTrend: {
      type: String,
      enum: ['STABLE', 'GRADUAL_DECLINE', 'ACCELERATED_DECAY', 'CRITICAL_DROP'],
      default: 'STABLE'
    },
    confidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], required: true },
    dataQuality: { type: mongoose.Schema.Types.Mixed, default: null },
    uncertaintyHours: {
      lower: { type: Number, required: true },
      upper: { type: Number, required: true }
    },
    mainFactors: [{ type: String }],
    recommendedAction: { type: String, required: true },
    exposureSummary: {
      degreeHoursAboveThreshold: { type: Number, default: 0 },
      excursionMinutes: { type: Number, default: 0 },
      meanTempC: { type: Number, default: null },
      maxTempC: { type: Number, default: null }
    },
    foodSafetyDisclaimer: {
      type: String,
      default:
        'Quality degradation estimate only. Do NOT use AI predictions alone to certify food safety.'
    }
  },
  { timestamps: true }
);

predictionSchema.index({ shipmentId: 1, createdAt: -1 });

module.exports = {
  Prediction: mongoose.model('Prediction', predictionSchema)
};
