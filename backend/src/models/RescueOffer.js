const mongoose = require('mongoose');

const RESCUE_STATUSES = [
  'DISCOVERED',
  'PENDING_APPROVAL',
  'APPROVED_SIMULATED',
  'REDIRECTED_SIMULATED',
  'COMPLETED_SIMULATED',
  'REJECTED'
];

const rescueOfferSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    shipmentCode: { type: String, required: true },
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'DemoBuyer', required: true },
    buyerName: { type: String, required: true },
    commodityName: { type: String, required: true },
    recoverableQuantity: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'kg' },
    distanceKm: { type: Number, required: true },
    estimatedArrivalHours: { type: Number, required: true },
    remainingQualityWindowHours: { type: Number, required: true },
    illustrativePricePerUnit: { type: Number, required: true },
    transportCostInr: { type: Number, default: 0 },
    expectedQualityLossPct: { type: Number, required: true },
    potentialRecoveryValue: { type: Number, required: true },
    netRecoveryInr: { type: Number, default: 0 },
    estimatedFinancialLossAvoided: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: RESCUE_STATUSES, default: 'DISCOVERED' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    isSimulatedTransaction: { type: Boolean, default: true, required: true },
    isDemoData: { type: Boolean, default: true, required: true },
    disclaimer: {
      type: String,
      default: 'SIMULATED TRANSACTION & ILLUSTRATIVE MARKET PRICE — not a verified commercial offer.'
    }
  },
  { timestamps: true }
);

rescueOfferSchema.index({ shipmentId: 1, status: 1 });

module.exports = {
  RescueOffer: mongoose.model('RescueOffer', rescueOfferSchema),
  RESCUE_STATUSES
};
