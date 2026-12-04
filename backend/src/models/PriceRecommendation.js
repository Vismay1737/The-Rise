const mongoose = require('mongoose');

const priceRecommendationSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    commodityName: { type: String, required: true },
    originalPricePerUnit: { type: Number, required: true, min: 0 },
    marketReferencePrice: { type: Number, default: null },
    suggestedPriceRange: {
      min: { type: Number, required: true },
      max: { type: Number, required: true }
    },
    estimatedDiscountPct: { type: Number, required: true, min: 0, max: 100 },
    urgencyOfSale: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'IMMEDIATE'], required: true },
    reason: { type: String, required: true },
    isCommercialEstimateOnly: { type: Boolean, default: true }
  },
  { timestamps: true }
);

priceRecommendationSchema.index({ shipmentId: 1, createdAt: -1 });

module.exports = {
  PriceRecommendation: mongoose.model('PriceRecommendation', priceRecommendationSchema)
};
