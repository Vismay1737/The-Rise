const { CommodityProfile } = require('../models/CommodityProfile');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { Prediction } = require('../models/Prediction');
const { Recommendation } = require('../models/Recommendation');
const { Alert } = require('../models/Alert');
const { callAiService } = require('./aiClient');
const { appendShipmentEvent } = require('./cryptoRecordService');
const { analyzeShipmentDataQuality } = require('./dataQualityService');

function mapCommodityPayload(profile) {
  return {
    name: profile.name,
    category: profile.category,
    recommendedTempMinC: profile.recommendedTempRange.min,
    recommendedTempMaxC: profile.recommendedTempRange.max,
    recommendedHumidityMinPct: profile.recommendedHumidityRange?.min ?? 80,
    recommendedHumidityMaxPct: profile.recommendedHumidityRange?.max ?? 95,
    humidityApplicable: profile.recommendedHumidityRange?.applicable ?? true,
    baselineShelfLifeHours: profile.baselineShelfLifeHours,
    referenceTempC: profile.referenceTempC,
    q10Factor: profile.q10Factor,
    activationEnergyJmol: profile.activationEnergyJmol,
    humiditySensitivity: profile.humiditySensitivity ?? 0.3,
    warningTempC: profile.excursionThresholds.warningTempC,
    criticalTempC: profile.excursionThresholds.criticalTempC,
    maxExcursionMinutes: profile.excursionThresholds.maxExcursionMinutes
  };
}

/**
 * Local physics fallback if the Python FastAPI process is temporarily unavailable.
 */
function localPhysicsFallback(payload) {
  const c = payload.commodity;
  const temps =
    payload.monitoringMode === 'iot' && payload.readings.length
      ? payload.readings.map((r) => r.temperatureC)
      : payload.environmentalEstimates.length
        ? payload.environmentalEstimates.map((e) => e.estimatedCargoExposureTempC)
        : [c.referenceTempC];

  const meanT = temps.reduce((a, b) => a + b, 0) / temps.length;
  const maxT = Math.max(...temps);
  const mult = Math.pow(c.q10Factor, Math.max(-3, Math.min(4, (meanT - c.referenceTempC) / 10)));
  const consumed = Math.max(0.5, payload.elapsedHours || 1) * mult + (payload.delayHours || 0) * mult * 0.5;
  const remaining = Math.max(0, Number((c.baselineShelfLifeHours - consumed).toFixed(1)));
  const degradationPct = Math.min(100, Number(((consumed / c.baselineShelfLifeHours) * 100).toFixed(1)));
  const risk =
    remaining <= 12 || maxT >= c.criticalTempC
      ? 'CRITICAL'
      : remaining <= 36 || maxT >= c.warningTempC
        ? 'HIGH'
        : degradationPct >= 25
          ? 'MODERATE'
          : 'LOW';

  const spoilageProbabilityPct = Number(
    Math.min(98, Math.max(3, degradationPct * 0.65 + (maxT >= c.criticalTempC ? 32 : maxT >= c.warningTempC ? 16 : 2))).toFixed(1)
  );
  const freshnessTrend =
    remaining <= 12 || maxT >= c.criticalTempC
      ? 'CRITICAL_DROP'
      : maxT >= c.warningTempC
        ? 'ACCELERATED_DECAY'
        : degradationPct >= 18
          ? 'GRADUAL_DECLINE'
          : 'STABLE';

  return {
    shelfLife: {
      shipmentId: payload.shipmentCode,
      commodity: c.name,
      initialShelfLifeHours: c.baselineShelfLifeHours,
      remainingShelfLifeHours: remaining,
      qualityDegradationPct: degradationPct,
      spoilageProbabilityPct,
      spoilageRisk: risk,
      freshnessTrend,
      confidence: payload.monitoringMode === 'iot' ? 'MEDIUM' : 'LOW',
      uncertaintyHours: {
        lower: Math.max(0, Number((remaining * 0.8).toFixed(1))),
        upper: Math.min(c.baselineShelfLifeHours, Number((remaining * 1.2).toFixed(1)))
      },
      mainFactors: [
        maxT >= c.warningTempC ? `Elevated temperature (${maxT}°C)` : 'Nominal temperature trajectory',
        'Computed via Backend Q10 Fallback (AI Service unreachable)'
      ],
      recommendedAction:
        risk === 'CRITICAL' || risk === 'HIGH'
          ? 'Inspect shipment and prioritize cold storage or early sale'
          : 'Continue monitoring shipment conditions',
      modelType: 'Backend-Q10-Fallback',
      dataSource: payload.dataSource,
      exposureSummary: {
        degreeHoursAboveThreshold: Number(
          (Math.max(0, meanT - c.recommendedTempMaxC) * Math.max(1, payload.elapsedHours || 1)).toFixed(2)
        ),
        excursionMinutes: temps.filter((t) => t >= c.warningTempC).length * 10,
        meanTempC: Number(meanT.toFixed(2)),
        maxTempC: Number(maxT.toFixed(2))
      },
      foodSafetyDisclaimer:
        'Quality degradation estimate only. Do NOT use AI freshness predictions alone to certify food safety.'
    },
    recommendation: {
      actionCode: risk === 'CRITICAL' ? 'IMMEDIATE_INSPECT' : 'MONITOR',
      recommendedAction:
        risk === 'CRITICAL' || risk === 'HIGH'
          ? 'Inspect shipment and consider cold storage or prioritized delivery'
          : 'Continue transportation under current refrigeration settings',
      reason: `Estimated remaining shelf life is ${remaining}h (${risk} risk).`,
      supportingData: { remainingShelfLifeHours: remaining, spoilageRisk: risk },
      urgency: risk === 'CRITICAL' ? 'IMMEDIATE' : risk === 'HIGH' ? 'HIGH' : 'LOW',
      expectedBenefit: 'Reduces post-harvest spoilage risk.',
      confidence: payload.monitoringMode === 'iot' ? 'MEDIUM' : 'LOW',
      voiAnalysis: {
        currentUncertaintyHours: Number((remaining * 0.4).toFixed(1)),
        missingInfo: payload.monitoringMode === 'sensorless' ? ['Direct cargo sensor measurements'] : [],
        suggestedMeasurement:
          payload.monitoringMode === 'sensorless'
            ? 'Perform handheld cargo temperature check'
            : 'Continue routine logging',
        expectedDecisionImprovement: payload.monitoringMode === 'sensorless' ? 'High' : 'Low',
        inspectionPriority: payload.monitoringMode === 'sensorless' ? 'HIGH' : 'LOW'
      },
      coolerHealth: {
        status: 'UNKNOWN',
        avgRecoveryMinutes: null,
        warningEvents: 0,
        maintenanceRecommendation: 'Full cooler health evaluation requires AI service connection.',
        isEstimatedIndicator: true
      }
    }
  };
}

async function runShipmentPrediction(shipment, actor = null) {
  const profile = await CommodityProfile.findById(shipment.commodityProfileId);
  if (!profile) {
    throw new Error('Shipment commodity profile not found');
  }

  const [readings, envReadings, latestLoc, dqReport] = await Promise.all([
    SensorReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).limit(500).lean(),
    EnvironmentalReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).limit(200).lean(),
    ShipmentLocation.findOne({ shipmentId: shipment._id }).sort({ recordedAt: -1 }).lean(),
    analyzeShipmentDataQuality(shipment)
  ]);

  let dataSource = 'EXTERNAL_ESTIMATE';
  if (shipment.monitoringMode === 'iot' && readings.length > 0) {
    dataSource = readings.some((r) => r.dataSource === 'IOT_MEASURED')
      ? 'IOT_MEASURED'
      : 'IOT_SIMULATED';
  } else if (envReadings.length > 0) {
    dataSource = envReadings[envReadings.length - 1].dataSource;
  }

  const elapsedHours = Math.max(
    0,
    (Date.now() - new Date(shipment.dispatchAt).getTime()) / 3600000
  );

  const aiPayload = {
    shipmentCode: shipment.shipmentCode,
    commodity: mapCommodityPayload(profile),
    monitoringMode: shipment.monitoringMode,
    dataSource,
    elapsedHours: Number(elapsedHours.toFixed(2)),
    delayHours: Number(((shipment.delayMinutes || 0) / 60).toFixed(2)),
    deviceStatus: dqReport.deviceStatus,
    lastLocationAt: latestLoc?.recordedAt ? new Date(latestLoc.recordedAt).toISOString() : null,
    gpsSignalLost: dqReport.gpsDisconnected,
    nowIso: new Date().toISOString(),
    readings: readings.map((r) => ({
      temperatureC: r.temperatureC,
      humidityPct: r.humidityPct ?? null,
      doorOpen: r.doorOpen ?? null,
      recordedAt: new Date(r.recordedAt).toISOString()
    })),
    environmentalEstimates: envReadings.map((e) => ({
      ambientTempC: e.ambientTempC,
      estimatedCargoExposureTempC: e.estimatedCargoExposureTempC,
      ambientHumidityPct: e.ambientHumidityPct ?? null,
      trafficDelayMinutes: e.trafficDelayMinutes ?? 0,
      recordedAt: new Date(e.recordedAt).toISOString()
    }))
  };

  let shelfLife;
  let recData;
  try {
    [shelfLife, recData] = await Promise.all([
      callAiService('/predict/shelf-life', { method: 'POST', body: JSON.stringify(aiPayload) }),
      callAiService('/predict/recommendations', { method: 'POST', body: JSON.stringify(aiPayload) })
    ]);
  } catch {
    const fb = localPhysicsFallback(aiPayload);
    shelfLife = { ...fb.shelfLife, dataQuality: dqReport };
    recData = fb.recommendation;
  }

  const predictionDoc = await Prediction.create({
    shipmentId: shipment._id,
    commodityName: profile.name,
    modelType: shelfLife.modelType,
    dataSource: shelfLife.dataSource,
    isDemoData: Boolean(shipment.isDemoData),
    initialShelfLifeHours: shelfLife.initialShelfLifeHours,
    remainingShelfLifeHours: shelfLife.remainingShelfLifeHours,
    qualityDegradationPct: shelfLife.qualityDegradationPct,
    spoilageProbabilityPct: shelfLife.spoilageProbabilityPct ?? 25,
    spoilageRisk: shelfLife.spoilageRisk,
    freshnessTrend: shelfLife.freshnessTrend || 'STABLE',
    confidence: shelfLife.confidence,
    uncertaintyHours: shelfLife.uncertaintyHours,
    mainFactors: shelfLife.mainFactors,
    recommendedAction: shelfLife.recommendedAction,
    exposureSummary: shelfLife.exposureSummary,
    dataQuality: shelfLife.dataQuality || dqReport,
    foodSafetyDisclaimer: shelfLife.foodSafetyDisclaimer
  });

  const recommendationDoc = await Recommendation.create({
    shipmentId: shipment._id,
    predictionId: predictionDoc._id,
    actionCode: recData.actionCode,
    recommendedAction: recData.recommendedAction,
    reason: recData.reason,
    supportingData: recData.supportingData,
    urgency: recData.urgency,
    expectedBenefit: recData.expectedBenefit,
    confidence: recData.confidence,
    voiAnalysis: recData.voiAnalysis,
    coolerHealth: {
      status: recData.coolerHealth?.status || 'UNKNOWN',
      avgRecoveryMinutes: recData.coolerHealth?.avgRecoveryMinutes ?? null,
      warningEvents: recData.coolerHealth?.warningEvents ?? 0,
      maintenanceRecommendation: recData.coolerHealth?.maintenanceRecommendation || '',
      isEstimatedIndicator: true
    }
  });

  shipment.currentRiskLevel = shelfLife.spoilageRisk;
  shipment.latestRemainingShelfLifeHours = shelfLife.remainingShelfLifeHours;
  await shipment.save();

  if (shelfLife.spoilageRisk === 'HIGH' || shelfLife.spoilageRisk === 'CRITICAL') {
    const recentAlert = await Alert.findOne({
      shipmentId: shipment._id,
      type: 'HIGH_SPOILAGE_RISK',
      acknowledged: false,
      createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) }
    });
    if (!recentAlert) {
      await Alert.create({
        shipmentId: shipment._id,
        type: 'HIGH_SPOILAGE_RISK',
        severity: shelfLife.spoilageRisk === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        title: `${shelfLife.spoilageRisk} Spoilage Risk (${shelfLife.remainingShelfLifeHours}h remaining)`,
        message: `${profile.name} shipment ${shipment.shipmentCode} estimated at ${shelfLife.remainingShelfLifeHours}h remaining shelf life. ${shelfLife.recommendedAction}`,
        triggerValue: shelfLife.remainingShelfLifeHours,
        thresholdValue: 36,
        dataSource: shelfLife.dataSource
      });
    }
  }

  await appendShipmentEvent({
    shipmentId: shipment._id,
    eventType: 'AI_PREDICTION_RECORDED',
    actorId: actor?._id ? String(actor._id) : 'SYSTEM_AI',
    actorRole: actor?.role || 'system',
    provenance: 'AI_GENERATED',
    eventData: {
      predictionId: String(predictionDoc._id),
      remainingShelfLifeHours: shelfLife.remainingShelfLifeHours,
      spoilageRisk: shelfLife.spoilageRisk,
      confidence: shelfLife.confidence,
      dataSource: shelfLife.dataSource
    }
  });

  return { prediction: predictionDoc, recommendation: recommendationDoc };
}

module.exports = {
  mapCommodityPayload,
  runShipmentPrediction
};
