const mongoose = require('mongoose');

const DECISION_ACTIONS = [
  'CONTINUE_TRANSPORT',
  'REROUTE_SHIPMENT',
  'SELL_EARLY',
  'FIND_NEARBY_BUYERS',
  'MOVE_TO_COLD_STORAGE',
  'REQUEST_MAINTENANCE',
  'REQUEST_MANUAL_QUALITY_INSPECTION'
];

const decisionOutcomeSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    shipmentCode: { type: String, required: true },
    commodityName: { type: String, required: true },
    recommendedAction: { type: String, enum: DECISION_ACTIONS, required: true },
    userApprovedAction: { type: String, enum: DECISION_ACTIONS, default: null },
    decisionStatus: {
      type: String,
      enum: ['PROPOSED', 'APPROVED', 'REJECTED', 'EXECUTED', 'OUTCOME_LOGGED'],
      default: 'PROPOSED'
    },
    actualActionTaken: { type: String, default: '' },
    quantityOriginal: { type: Number, required: true, min: 0 },
    quantityRecovered: { type: Number, default: null, min: 0 },
    quantityDiscarded: { type: Number, default: null, min: 0 },
    estimatedRecoveryInr: { type: Number, default: 0 },
    estimatedLossAvoidedInr: { type: Number, default: 0 },
    estimatedOperationalCostInr: { type: Number, default: 0 },
    actualSellingPricePerUnit: { type: Number, default: null, min: 0 },
    actualOperationalExpensesInr: { type: Number, default: null, min: 0 },
    actualNetRecoveryInr: { type: Number, default: null },
    actualLossAvoidedInr: { type: Number, default: null },
    selectedTargetName: { type: String, default: '' },
    confidenceScore: { type: Number, min: 0, max: 100, default: 70 },
    foodSafetyFlagged: { type: Boolean, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    outcomeRecordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    outcomeRecordedAt: { type: Date, default: null },
    notes: { type: String, default: '' },
    isDemoData: { type: Boolean, default: false, index: true },
    isSimulatedEstimateOnly: { type: Boolean, default: true }
  },
  { timestamps: true }
);

decisionOutcomeSchema.index({ shipmentId: 1, createdAt: -1 });

module.exports = {
  DecisionOutcome: mongoose.model('DecisionOutcome', decisionOutcomeSchema),
  DECISION_ACTIONS
};
