const { z } = require('zod');
const { COMMODITY_CATEGORIES } = require('../models/CommodityProfile');

const createCommoditySchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(COMMODITY_CATEGORIES),
  variety: z.string().trim().min(1).max(80).default('Standard'),
  recommendedTempRange: z.object({
    min: z.number(),
    max: z.number()
  }),
  recommendedHumidityRange: z
    .object({
      applicable: z.boolean().default(true),
      min: z.number().min(0).max(100).default(80),
      max: z.number().min(0).max(100).default(95)
    })
    .optional(),
  baselineShelfLifeHours: z.number().positive(),
  referenceTempC: z.number(),
  q10Factor: z.number().min(1.0).max(5.0),
  activationEnergyJmol: z.number().min(10000),
  temperatureSensitivity: z.number().min(0.1).max(5.0).default(1.0),
  humiditySensitivity: z.number().min(0).max(2.0).default(0.3),
  excursionThresholds: z.object({
    warningTempC: z.number(),
    criticalTempC: z.number(),
    maxExcursionMinutes: z.number().min(5)
  }),
  qualityDegradationRatePerHour: z.number().positive().default(0.5),
  isIllustrativeDefault: z.boolean().optional().default(false),
  calibrationNote: z.string().max(400).optional()
});

const updateCommoditySchema = createCommoditySchema.partial();

module.exports = {
  createCommoditySchema,
  updateCommoditySchema
};
