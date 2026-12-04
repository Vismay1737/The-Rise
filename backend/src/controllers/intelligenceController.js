const { z } = require('zod');
const { Shipment } = require('../models/Shipment');
const { CommodityProfile } = require('../models/CommodityProfile');
const { PriceRecommendation } = require('../models/PriceRecommendation');
const { Recommendation } = require('../models/Recommendation');
const { assertShipmentAccess } = require('../utils/shipmentAccess');
const { callAiService } = require('../services/aiClient');
const { mapCommodityPayload, runShipmentPrediction } = require('../services/predictionService');
const { appendShipmentEvent } = require('../services/cryptoRecordService');
const AppError = require('../utils/AppError');

const runPredictionSchema = z.object({
  shipmentId: z.string().min(1)
});

const routeCompareSchema = z.object({
  shipmentId: z.string().min(1),
  routes: z
    .array(
      z.object({
        routeName: z.string().min(2),
        distanceKm: z.number().positive(),
        durationHours: z.number().positive(),
        expectedDelayHours: z.number().min(0).default(0),
        estimatedCargoTempC: z.number(),
        isSimulated: z.boolean().default(true)
      })
    )
    .optional()
});

const pricingSchema = z.object({
  shipmentId: z.string().min(1),
  marketReferencePrice: z.number().min(0).optional().nullable()
});

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.max(25, Math.round(R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))));
}

async function runPrediction(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.body.shipmentId);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const result = await runShipmentPrediction(shipment, req.user);
    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function compareRoutes(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.body.shipmentId);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const profile = await CommodityProfile.findById(shipment.commodityProfileId);
    const dist = haversineKm(shipment.origin, shipment.destination);
    const targetT = shipment.storageConfig?.targetTempC ?? profile.referenceTempC;

    // Generate clearly labelled simulated route candidates if none provided by live routing API
    const candidates =
      req.body.routes && req.body.routes.length > 0
        ? req.body.routes
        : [
            {
              routeName: 'Direct Highway (Congestion & Heat Exposure)',
              distanceKm: dist,
              durationHours: Number((dist / 52).toFixed(1)),
              expectedDelayHours: 2.8,
              estimatedCargoTempC: Number((targetT + 4.5).toFixed(1)),
              isSimulated: true
            },
            {
              routeName: 'Cooler Express Corridor (Night / Shaded)',
              distanceKm: Math.round(dist * 1.12),
              durationHours: Number(((dist * 1.12) / 58).toFixed(1)),
              expectedDelayHours: 0.4,
              estimatedCargoTempC: Number((targetT + 0.4).toFixed(1)),
              isSimulated: true
            },
            {
              routeName: 'Regional Hub Staging Route (Cold-Hub Relay)',
              distanceKm: Math.round(dist * 1.2),
              durationHours: Number(((dist * 1.2) / 55).toFixed(1)),
              expectedDelayHours: 0.8,
              estimatedCargoTempC: Number(targetT.toFixed(1)),
              isSimulated: true
            }
          ];

    const remaining = shipment.latestRemainingShelfLifeHours ?? profile.baselineShelfLifeHours;
    let comparison;
    try {
      comparison = await callAiService('/predict/route-comparison', {
        method: 'POST',
        body: JSON.stringify({
          shipmentCode: shipment.shipmentCode,
          commodity: mapCommodityPayload(profile),
          remainingShelfLifeHours: remaining,
          routes: candidates
        })
      });
    } catch {
      const scored = candidates
        .map((r) => {
          const totalDurationHours = Number((r.durationHours + r.expectedDelayHours).toFixed(2));
          const mult = Math.pow(profile.q10Factor, (r.estimatedCargoTempC - profile.referenceTempC) / 10);
          const loss = Number((totalDurationHours * mult).toFixed(1));
          const remAfter = Math.max(0, Number((remaining - loss).toFixed(1)));
          return {
            routeName: r.routeName,
            distanceKm: r.distanceKm,
            totalDurationHours,
            estimatedCargoTempC: r.estimatedCargoTempC,
            freshnessLossHours: loss,
            projectedRemainingAfterRouteHours: remAfter,
            riskOnArrival: remAfter <= 12 ? 'CRITICAL' : remAfter <= 36 ? 'HIGH' : 'LOW',
            isSimulated: r.isSimulated
          };
        })
        .sort((a, b) => a.freshnessLossHours - b.freshnessLossHours);
      comparison = {
        shipmentId: shipment.shipmentCode,
        recommendedRoute: scored[0].routeName,
        selectionBasis: 'Minimum projected effective shelf-life loss (Backend Fallback)',
        isSimulatedComparison: true,
        routes: scored
      };
    }

    return res.json({ success: true, data: comparison });
  } catch (err) {
    return next(err);
  }
}

async function recommendPricing(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.body.shipmentId);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const profile = await CommodityProfile.findById(shipment.commodityProfileId);
    const remaining = shipment.latestRemainingShelfLifeHours ?? profile.baselineShelfLifeHours;
    const risk = shipment.currentRiskLevel === 'UNKNOWN' ? 'LOW' : shipment.currentRiskLevel;
    const originalPrice = shipment.baselinePricePerUnit || 2.0;

    let pricing;
    try {
      pricing = await callAiService('/predict/dynamic-price', {
        method: 'POST',
        body: JSON.stringify({
          shipmentCode: shipment.shipmentCode,
          commodityName: profile.name,
          originalPricePerUnit: originalPrice,
          marketReferencePrice: req.body.marketReferencePrice ?? null,
          initialShelfLifeHours: profile.baselineShelfLifeHours,
          remainingShelfLifeHours: remaining,
          spoilageRisk: risk
        })
      });
    } catch {
      const discount = risk === 'CRITICAL' ? 35 : risk === 'HIGH' ? 20 : risk === 'MODERATE' ? 8 : 0;
      const base = req.body.marketReferencePrice ?? originalPrice;
      const mid = base * (1 - discount / 100);
      pricing = {
        shipmentId: shipment.shipmentCode,
        commodityName: profile.name,
        originalPricePerUnit: originalPrice,
        marketReferencePrice: req.body.marketReferencePrice ?? null,
        suggestedPriceRange: {
          min: Number((mid * 0.94).toFixed(2)),
          max: Number((mid * 1.06).toFixed(2))
        },
        estimatedDiscountPct: discount,
        urgencyOfSale: risk === 'CRITICAL' ? 'IMMEDIATE' : risk === 'HIGH' ? 'HIGH' : risk === 'MODERATE' ? 'MEDIUM' : 'LOW',
        reason: 'Suggested commercial estimate derived from remaining shelf-life ratio (fallback).',
        isCommercialEstimateOnly: true
      };
    }

    const doc = await PriceRecommendation.create({
      shipmentId: shipment._id,
      commodityName: pricing.commodityName,
      originalPricePerUnit: pricing.originalPricePerUnit,
      marketReferencePrice: pricing.marketReferencePrice,
      suggestedPriceRange: pricing.suggestedPriceRange,
      estimatedDiscountPct: pricing.estimatedDiscountPct,
      urgencyOfSale: pricing.urgencyOfSale,
      reason: pricing.reason,
      isCommercialEstimateOnly: true
    });

    await appendShipmentEvent({
      shipmentId: shipment._id,
      eventType: 'DYNAMIC_PRICE_SUGGESTED',
      actorId: String(req.user._id),
      actorRole: req.user.role,
      provenance: 'AI_GENERATED',
      eventData: {
        suggestedPriceRange: pricing.suggestedPriceRange,
        estimatedDiscountPct: pricing.estimatedDiscountPct
      }
    });

    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    return next(err);
  }
}

async function getShipmentPricing(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const history = await PriceRecommendation.find({ shipmentId: shipment._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return res.json({ success: true, data: history });
  } catch (err) {
    return next(err);
  }
}

async function getCoolerHealth(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const latestRec = await Recommendation.findOne({ shipmentId: shipment._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      data: latestRec?.coolerHealth || {
        status: 'UNKNOWN',
        avgRecoveryMinutes: null,
        warningEvents: 0,
        maintenanceRecommendation: 'Run AI prediction after ingesting telemetry to estimate cooler health.',
        isEstimatedIndicator: true
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function getVoiAnalysis(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const latestRec = await Recommendation.findOne({ shipmentId: shipment._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      success: true,
      data: latestRec?.voiAnalysis || {
        currentUncertaintyHours: 0,
        missingInfo: ['No prediction executed yet'],
        suggestedMeasurement: 'Run prediction analysis',
        expectedDecisionImprovement: 'Medium',
        inspectionPriority: 'MEDIUM'
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  runPredictionSchema,
  routeCompareSchema,
  pricingSchema,
  runPrediction,
  compareRoutes,
  recommendPricing,
  getShipmentPricing,
  getCoolerHealth,
  getVoiAnalysis
};
