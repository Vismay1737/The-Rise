const mongoose = require('mongoose');

const COMMODITY_CATEGORIES = ['fruit', 'vegetable', 'fish', 'dairy'];

const commodityProfileSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: COMMODITY_CATEGORIES, required: true },
    variety: { type: String, trim: true, default: 'Standard' },
    recommendedTempRange: {
      min: { type: Number, required: true },
      max: { type: Number, required: true }
    },
    recommendedHumidityRange: {
      applicable: { type: Boolean, default: true },
      min: { type: Number, default: 80 },
      max: { type: Number, default: 95 }
    },
    baselineShelfLifeHours: { type: Number, required: true, min: 1 },
    referenceTempC: { type: Number, required: true },
    q10Factor: { type: Number, required: true, min: 1.0, max: 5.0 },
    activationEnergyJmol: { type: Number, required: true, min: 10000 },
    temperatureSensitivity: { type: Number, default: 1.0, min: 0.1, max: 5.0 },
    humiditySensitivity: { type: Number, default: 0.3, min: 0.0, max: 2.0 },
    excursionThresholds: {
      warningTempC: { type: Number, required: true },
      criticalTempC: { type: Number, required: true },
      maxExcursionMinutes: { type: Number, required: true, min: 5 }
    },
    qualityDegradationRatePerHour: { type: Number, default: 0.8, min: 0.01 },
    isIllustrativeDefault: { type: Boolean, default: true },
    calibrationNote: {
      type: String,
      default: 'Illustrative default profile pending food-science validation.'
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

commodityProfileSchema.index({ name: 1, variety: 1 }, { unique: true });

module.exports = {
  CommodityProfile: mongoose.model('CommodityProfile', commodityProfileSchema),
  COMMODITY_CATEGORIES
};
