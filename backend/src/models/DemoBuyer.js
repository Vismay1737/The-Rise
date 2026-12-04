const mongoose = require('mongoose');

const BUYER_CATEGORIES = [
  'VEGETABLE_WHOLESALER',
  'FRUIT_WHOLESALER',
  'FISH_MARKET',
  'SEAFOOD_PROCESSING_UNIT',
  'DAIRY_COLLECTION_CENTRE',
  'FOOD_PROCESSING_FACILITY',
  'RESTAURANT',
  'RETAIL_DISTRIBUTOR'
];

const demoBuyerSchema = new mongoose.Schema(
  {
    buyerName: { type: String, required: true, trim: true },
    category: { type: String, enum: BUYER_CATEGORIES, required: true },
    acceptedCommodities: [{ type: String, trim: true, required: true }],
    city: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    availableCapacityKg: { type: Number, required: true, min: 0 },
    illustrativePricePerKg: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    marketStatus: {
      type: String,
      enum: ['DEMO_AVAILABLE', 'DEMO_LIMITED', 'DEMO_FULL'],
      default: 'DEMO_AVAILABLE'
    },
    isDemoData: { type: Boolean, default: true, required: true },
    fictionalDisclaimer: {
      type: String,
      default: 'Fictional demo buyer business; illustrative pricing requires verified buyer quotation.'
    }
  },
  { timestamps: true }
);

demoBuyerSchema.index({ category: 1, marketStatus: 1 });
demoBuyerSchema.index({ acceptedCommodities: 1 });

module.exports = {
  DemoBuyer: mongoose.model('DemoBuyer', demoBuyerSchema),
  BUYER_CATEGORIES
};
