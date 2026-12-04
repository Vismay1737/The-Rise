const { CommodityProfile } = require('../models/CommodityProfile');

const DEFAULT_COMMODITIES = [
  {
    name: 'Tomato',
    category: 'fruit',
    variety: 'Roma / Vine-Ripened',
    recommendedTempRange: { min: 10, max: 13 },
    recommendedHumidityRange: { applicable: true, min: 85, max: 95 },
    baselineShelfLifeHours: 240,
    referenceTempC: 12,
    q10Factor: 2.1,
    activationEnergyJmol: 54000,
    temperatureSensitivity: 1.2,
    humiditySensitivity: 0.4,
    excursionThresholds: { warningTempC: 15, criticalTempC: 20, maxExcursionMinutes: 60 },
    qualityDegradationRatePerHour: 0.42,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Tomato).'
  },
  {
    name: 'Banana',
    category: 'fruit',
    variety: 'Cavendish Green-Stage',
    recommendedTempRange: { min: 13, max: 14.5 },
    recommendedHumidityRange: { applicable: true, min: 85, max: 95 },
    baselineShelfLifeHours: 336,
    referenceTempC: 13.5,
    q10Factor: 2.3,
    activationEnergyJmol: 58000,
    temperatureSensitivity: 1.35,
    humiditySensitivity: 0.35,
    excursionThresholds: { warningTempC: 16, criticalTempC: 22, maxExcursionMinutes: 45 },
    qualityDegradationRatePerHour: 0.3,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Banana; chilling injury below 12C).'
  },
  {
    name: 'Mango',
    category: 'fruit',
    variety: 'Alphonso / Kent',
    recommendedTempRange: { min: 10, max: 13 },
    recommendedHumidityRange: { applicable: true, min: 85, max: 90 },
    baselineShelfLifeHours: 288,
    referenceTempC: 12,
    q10Factor: 2.2,
    activationEnergyJmol: 56000,
    temperatureSensitivity: 1.25,
    humiditySensitivity: 0.35,
    excursionThresholds: { warningTempC: 15, criticalTempC: 21, maxExcursionMinutes: 60 },
    qualityDegradationRatePerHour: 0.35,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Mango).'
  },
  {
    name: 'Leafy Vegetables',
    category: 'vegetable',
    variety: 'Spinach / Romaine Lettuce',
    recommendedTempRange: { min: 0, max: 2 },
    recommendedHumidityRange: { applicable: true, min: 95, max: 98 },
    baselineShelfLifeHours: 168,
    referenceTempC: 1,
    q10Factor: 2.6,
    activationEnergyJmol: 64000,
    temperatureSensitivity: 1.6,
    humiditySensitivity: 0.85,
    excursionThresholds: { warningTempC: 5, criticalTempC: 10, maxExcursionMinutes: 30 },
    qualityDegradationRatePerHour: 0.6,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Leafy Vegetables).'
  },
  {
    name: 'Fresh Fish',
    category: 'fish',
    variety: 'Chilled Marine Fillet',
    recommendedTempRange: { min: 0, max: 2 },
    recommendedHumidityRange: { applicable: false, min: 85, max: 98 },
    baselineShelfLifeHours: 72,
    referenceTempC: 1,
    q10Factor: 3.0,
    activationEnergyJmol: 75000,
    temperatureSensitivity: 2.2,
    humiditySensitivity: 0.1,
    excursionThresholds: { warningTempC: 4, criticalTempC: 8, maxExcursionMinutes: 20 },
    qualityDegradationRatePerHour: 1.38,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Fresh Fish under chilled storage).'
  },
  {
    name: 'Chilled Pasteurized Milk',
    category: 'dairy',
    variety: 'Whole Pasteurized',
    recommendedTempRange: { min: 1, max: 4 },
    recommendedHumidityRange: { applicable: false, min: 70, max: 90 },
    baselineShelfLifeHours: 144,
    referenceTempC: 3,
    q10Factor: 2.8,
    activationEnergyJmol: 72000,
    temperatureSensitivity: 1.9,
    humiditySensitivity: 0.05,
    excursionThresholds: { warningTempC: 6, criticalTempC: 10, maxExcursionMinutes: 25 },
    qualityDegradationRatePerHour: 0.7,
    isIllustrativeDefault: true,
    calibrationNote: 'Illustrative default profile pending food-science validation (Chilled Pasteurized Milk).'
  }
];

async function ensureDefaultCommodities() {
  for (const item of DEFAULT_COMMODITIES) {
    await CommodityProfile.updateOne(
      { name: item.name, variety: item.variety },
      { $setOnInsert: item },
      { upsert: true }
    );
  }
}

module.exports = {
  DEFAULT_COMMODITIES,
  ensureDefaultCommodities
};
