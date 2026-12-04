const mongoose = require('mongoose');

const recommendationSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    predictionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prediction', default: null },
    actionCode: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    reason: { type: String, required: true },
    supportingData: { type: mongoose.Schema.Types.Mixed, default: {} },
    urgency: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'IMMEDIATE'], required: true },
    expectedBenefit: { type: String, required: true },
    confidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], required: true },
    voiAnalysis: {
      currentUncertaintyHours: { type: Number, default: 0 },
      missingInfo: [{ type: String }],
      suggestedMeasurement: { type: String, default: 'None required' },
      expectedDecisionImprovement: { type: String, default: 'Low' },
      inspectionPriority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW' }
    },
    coolerHealth: {
      status: {
        type: String,
        enum: ['NORMAL', 'RECOVERING', 'UNSTABLE', 'DEGRADED', 'UNKNOWN'],
        default: 'UNKNOWN'
      },
      avgRecoveryMinutes: { type: Number, default: null },
      warningEvents: { type: Number, default: 0 },
      maintenanceRecommendation: { type: String, default: '' },
      isEstimatedIndicator: { type: Boolean, default: true }
    },
    status: { type: String, enum: ['active', 'acted', 'dismissed'], default: 'active' }
  },
  { timestamps: true }
);

recommendationSchema.index({ shipmentId: 1, createdAt: -1 });

module.exports = {
  Recommendation: mongoose.model('Recommendation', recommendationSchema)
};
