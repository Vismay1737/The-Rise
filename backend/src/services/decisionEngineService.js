const { Shipment } = require('../models/Shipment');
const { CommodityProfile } = require('../models/CommodityProfile');
const { Prediction } = require('../models/Prediction');
const { Recommendation } = require('../models/Recommendation');
const { Alert } = require('../models/Alert');
const { IoTDevice } = require('../models/IoTDevice');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { ColdStorageFacility } = require('../models/ColdStorageFacility');
const { DemoBuyer } = require('../models/DemoBuyer');
const { DecisionOutcome, DECISION_ACTIONS } = require('../models/DecisionOutcome');
const { evaluateRescueBuyers } = require('../seed/demoOffers');
const { analyzeShipmentDataQuality } = require('./dataQualityService');
const { runShipmentPrediction } = require('./predictionService');
const { buildEconomicComparison } = require('./economicOptimizerService');
const { appendShipmentEvent } = require('./cryptoRecordService');
const AppError = require('../utils/AppError');

function confidenceToScore(confidenceLabel, dqScore) {
  const base = confidenceLabel === 'HIGH' ? 88 : confidenceLabel === 'MEDIUM' ? 68 : 42;
  return Math.max(15, Math.min(98, Math.round(0.6 * base + 0.4 * (dqScore || 75))));
}

async function analyzeShipmentDecision(shipmentId, { refresh = false } = {}) {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');

  const [profile, latestLoc, buyers, facilities, outcomes, latestAlert] = await Promise.all([
    CommodityProfile.findById(shipment.commodityProfileId).lean(),
    ShipmentLocation.findOne({ shipmentId: shipment._id }).sort({ recordedAt: -1 }).lean(),
    DemoBuyer.find({ isDemoData: true }).lean(),
    ColdStorageFacility.find({ isAvailable: true }).lean(),
    DecisionOutcome.find({ shipmentId: shipment._id }).sort({ createdAt: -1 }).limit(10).lean(),
    Alert.find({ shipmentId: shipment._id, acknowledged: false }).sort({ createdAt: -1 }).limit(5).lean()
  ]);

  let prediction = await Prediction.findOne({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean();
  let recommendation = await Recommendation.findOne({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean();

  if (!prediction || prediction.spoilageProbabilityPct === undefined || prediction.spoilageProbabilityPct === null || refresh) {
    try {
      const fresh = await runShipmentPrediction(shipment, null);
      prediction = fresh.prediction.toObject ? fresh.prediction.toObject() : fresh.prediction;
      recommendation = fresh.recommendation.toObject ? fresh.recommendation.toObject() : fresh.recommendation;
    } catch {
      // Fall back to existing prediction/telemetry if AI call is mocked/offline
    }
  }

  const dq = prediction?.dataQuality || (await analyzeShipmentDataQuality(shipment));
  const curLat = latestLoc?.lat ?? shipment.origin.lat;
  const curLng = latestLoc?.lng ?? shipment.origin.lng;

  // Nearby market buyer discovery (Freshness Rescue 2.0)
  const { eligible: eligibleBuyers, rejectedReasons } = evaluateRescueBuyers(
    shipment,
    buyers,
    curLat,
    curLng
  );

  // Financial option comparison A/B/C/D
  const economics = buildEconomicComparison({
    shipment,
    profile,
    prediction,
    currentLocation: { lat: curLat, lng: curLng },
    eligibleBuyers,
    facilities
  });

  const optMap = Object.fromEntries(economics.options.map((o) => [o.actionCode, o]));
  const risk = prediction.spoilageRisk || shipment.currentRiskLevel || 'LOW';
  const remainingLife = Number(prediction.remainingShelfLifeHours ?? shipment.latestRemainingShelfLifeHours ?? 48);
  const spoilProb = Number(
    prediction?.spoilageProbabilityPct ?? Math.min(99, Math.round(prediction?.qualityDegradationPct || 15))
  );
  const maxTemp = prediction?.exposureSummary?.maxTempC ?? dq?.maxTempC ?? null;
  const criticalThresh = profile?.excursionThresholds?.criticalTempC ?? 18;
  const isHighHazard = ['fish', 'dairy'].includes(profile?.category);

  const excursionMins = prediction?.exposureSummary?.excursionMinutes ?? (shipment.delayMinutes || 0);
  const maxExcursionAllowed = profile?.excursionThresholds?.maxExcursionMinutes ?? 20;

  // Non-negotiable Food Safety Check: never recommend selling suspected unsafe food for human consumption
  const foodSafetyHold = Boolean(
    (isHighHazard && maxTemp !== null && maxTemp >= criticalThresh && excursionMins >= maxExcursionAllowed) ||
      (risk === 'CRITICAL' &&
        (spoilProb >= 88 ||
          (isHighHazard && maxTemp !== null && maxTemp >= criticalThresh) ||
          remainingLife <= 1.2))
  );

  const coolerStatus = recommendation?.coolerHealth?.status || 'UNKNOWN';
  const baseConf = confidenceToScore(prediction.confidence, dq.score);

  const candidates = [
    {
      actionCode: 'CONTINUE_TRANSPORT',
      title: 'Continue Transport on Planned Corridor',
      reason:
        risk === 'LOW'
          ? `Conditions remain within ${profile?.name || 'commodity'} target bounds with ${remainingLife}h estimated shelf life.`
          : `Continuing incurs projected ₹${optMap.CONTINUE_TRANSPORT.estimatedSpoilageLossInr.toLocaleString()} spoilage loss due to ${shipment.delayMinutes || 0} min delay.`,
      expectedFinancialRecoveryInr: optMap.CONTINUE_TRANSPORT.expectedNetRecoveryInr,
      estimatedLossAvoidedInr: 0,
      additionalOperationalCostInr: optMap.CONTINUE_TRANSPORT.transportCostInr,
      timeRequiredHours: optMap.CONTINUE_TRANSPORT.timeRequiredHours,
      riskLevel: risk,
      confidenceScore: baseConf,
      dataFreshness: dq.dataFreshness,
      feasible: optMap.CONTINUE_TRANSPORT.feasible && !foodSafetyHold,
      foodSafetyAllowed: !foodSafetyHold,
      targetName: shipment.destination.name,
      scoreBoost: risk === 'LOW' ? 50000 : risk === 'MODERATE' && (shipment.delayMinutes || 0) < 30 ? 8000 : -12000
    },
    {
      actionCode: 'REROUTE_SHIPMENT',
      title: 'Reroute via Cooler Express Corridor',
      reason: `Switches to lower-heat corridor reducing arrival delay & cutting estimated spoilage loss to ₹${optMap.REROUTE_SHIPMENT.estimatedSpoilageLossInr.toLocaleString()}.`,
      expectedFinancialRecoveryInr: optMap.REROUTE_SHIPMENT.expectedNetRecoveryInr,
      estimatedLossAvoidedInr: optMap.REROUTE_SHIPMENT.lossAvoidedVsBaselineInr,
      additionalOperationalCostInr: optMap.REROUTE_SHIPMENT.transportCostInr,
      timeRequiredHours: optMap.REROUTE_SHIPMENT.timeRequiredHours,
      riskLevel: risk === 'CRITICAL' ? 'HIGH' : risk === 'HIGH' ? 'MODERATE' : 'LOW',
      confidenceScore: Math.max(25, baseConf - 4),
      dataFreshness: dq.dataFreshness,
      feasible: optMap.REROUTE_SHIPMENT.feasible && !foodSafetyHold,
      foodSafetyAllowed: !foodSafetyHold,
      targetName: optMap.REROUTE_SHIPMENT.targetName,
      scoreBoost: risk === 'MODERATE' || (shipment.delayMinutes || 0) >= 30 ? 12000 : 0
    },
    {
      actionCode: 'SELL_EARLY',
      title: 'Sell Early / Salvage Wholesale Recovery',
      reason: foodSafetyHold
        ? 'Blocked for direct human-consumption sale due to severe critical thermal exposure; inspection required.'
        : eligibleBuyers[0]
          ? `${eligibleBuyers[0].buyerName} in ${eligibleBuyers[0].city} accepts ${shipment.quantity} ${shipment.unit} within ${eligibleBuyers[0].estimatedArrivalHours}h (< ${remainingLife}h quality window).`
          : `Discounted immediate wholesale turnover avoids further quality decay.`,
      expectedFinancialRecoveryInr: foodSafetyHold ? 0 : optMap.SELL_EARLY.expectedNetRecoveryInr,
      estimatedLossAvoidedInr: foodSafetyHold ? 0 : optMap.SELL_EARLY.lossAvoidedVsBaselineInr,
      additionalOperationalCostInr: optMap.SELL_EARLY.transportCostInr,
      timeRequiredHours: optMap.SELL_EARLY.timeRequiredHours,
      riskLevel: foodSafetyHold ? 'CRITICAL' : risk === 'CRITICAL' ? 'HIGH' : 'MODERATE',
      confidenceScore: foodSafetyHold ? 15 : baseConf,
      dataFreshness: dq.dataFreshness,
      feasible: !foodSafetyHold && optMap.SELL_EARLY.feasible,
      foodSafetyAllowed: !foodSafetyHold,
      targetName: optMap.SELL_EARLY.targetName,
      scoreBoost: !foodSafetyHold && ['HIGH', 'CRITICAL'].includes(risk) ? 24000 : -15000
    },
    {
      actionCode: 'FIND_NEARBY_BUYERS',
      title: 'Redirect to Ranked Nearby Buyers (Freshness Rescue 2.0)',
      reason: foodSafetyHold
        ? 'Human-consumption buyer diversion suspended pending safety verification.'
        : eligibleBuyers.length
          ? `${eligibleBuyers.length} compatible buyers identified (${eligibleBuyers.slice(0, 3).map((b) => b.city).join(', ')}). Top net recovery: ₹${eligibleBuyers[0].netRecoveryInr.toLocaleString()}.`
          : 'No nearby buyers currently meet full cargo capacity and quality-window bounds.',
      expectedFinancialRecoveryInr: foodSafetyHold ? 0 : eligibleBuyers[0]?.netRecoveryInr || 0,
      estimatedLossAvoidedInr: foodSafetyHold ? 0 : optMap.SELL_EARLY.lossAvoidedVsBaselineInr,
      additionalOperationalCostInr: eligibleBuyers[0]?.transportCostInr || optMap.SELL_EARLY.transportCostInr,
      timeRequiredHours: eligibleBuyers[0]?.estimatedArrivalHours || optMap.SELL_EARLY.timeRequiredHours,
      riskLevel: foodSafetyHold ? 'CRITICAL' : eligibleBuyers.length ? 'MODERATE' : 'HIGH',
      confidenceScore: eligibleBuyers.length && !foodSafetyHold ? baseConf : 30,
      dataFreshness: dq.dataFreshness,
      feasible: !foodSafetyHold && eligibleBuyers.length > 0,
      foodSafetyAllowed: !foodSafetyHold,
      targetName: eligibleBuyers[0]?.buyerName || 'Nearby Coastal Market',
      scoreBoost: !foodSafetyHold && eligibleBuyers.length > 0 && ['HIGH', 'CRITICAL'].includes(risk) ? 26000 : -14000
    },
    {
      actionCode: 'MOVE_TO_COLD_STORAGE',
      title: 'Move to Nearest Compatible Cold Storage Hub',
      reason: `Halt thermal exposure by buffering in ${optMap.MOVE_TO_COLD_STORAGE.targetName} (2-day chill buffer ₹${optMap.MOVE_TO_COLD_STORAGE.storageCostInr.toLocaleString()}).`,
      expectedFinancialRecoveryInr: optMap.MOVE_TO_COLD_STORAGE.expectedNetRecoveryInr,
      estimatedLossAvoidedInr: optMap.MOVE_TO_COLD_STORAGE.lossAvoidedVsBaselineInr,
      additionalOperationalCostInr: optMap.MOVE_TO_COLD_STORAGE.transportCostInr + optMap.MOVE_TO_COLD_STORAGE.storageCostInr,
      timeRequiredHours: optMap.MOVE_TO_COLD_STORAGE.timeRequiredHours,
      riskLevel: risk === 'CRITICAL' ? 'HIGH' : 'MODERATE',
      confidenceScore: Math.max(30, baseConf - 2),
      dataFreshness: dq.dataFreshness,
      feasible: optMap.MOVE_TO_COLD_STORAGE.feasible && !foodSafetyHold,
      foodSafetyAllowed: !foodSafetyHold,
      targetName: optMap.MOVE_TO_COLD_STORAGE.targetName,
      scoreBoost: !foodSafetyHold && risk === 'HIGH' && remainingLife >= 24 ? 22000 : -4000
    },
    {
      actionCode: 'REQUEST_MAINTENANCE',
      title: 'Request Cooling Unit Inspection & Maintenance',
      reason:
        coolerStatus === 'DEGRADED' || coolerStatus === 'UNSTABLE'
          ? `Estimated cooling indicator is ${coolerStatus} (${recommendation?.coolerHealth?.warningEvents || 0} warning cycles). Service airflow/seals before further loss.`
          : dq.sensorOffline
            ? 'IoT node offline; inspect power, wiring, and reefer unit telemetry.'
            : 'Preventive refrigeration unit diagnostics at next hub.',
      expectedFinancialRecoveryInr: coolerStatus === 'DEGRADED' || coolerStatus === 'UNSTABLE' ? Math.round(economics.fullCargoValueInr * 0.72) : 0,
      estimatedLossAvoidedInr: coolerStatus === 'DEGRADED' || coolerStatus === 'UNSTABLE' ? Math.round(economics.fullCargoValueInr * 0.25) : 0,
      additionalOperationalCostInr: 1200,
      timeRequiredHours: 1.5,
      riskLevel: coolerStatus === 'DEGRADED' ? 'HIGH' : 'MODERATE',
      confidenceScore: dq.grade === 'HIGH' ? 82 : 58,
      dataFreshness: dq.dataFreshness,
      feasible: true,
      foodSafetyAllowed: true,
      targetName: 'Fleet Refrigeration Service',
      scoreBoost: coolerStatus === 'DEGRADED' || coolerStatus === 'UNSTABLE' ? 18000 : -20000
    },
    {
      actionCode: 'REQUEST_MANUAL_QUALITY_INSPECTION',
      title: foodSafetyHold ? 'Mandatory Food-Safety Inspection & Disposition' : 'Request Manual Probe & Quality Check',
      reason: foodSafetyHold
        ? `CRITICAL SAFETY GATE: ${profile?.name || 'Cargo'} exceeded critical thermal limits (${maxTemp ?? 'high'}°C). Do not sell for consumption until qualified inspector clears or routes to non-food disposition.`
        : dq.recommendManualInspection
          ? `Data quality is ${dq.grade} (${dq.issues[0] || 'unreliable telemetry'}). Verify pulp temperature manually before economic action.`
          : 'Routine quality checkpoint confirmation.',
      expectedFinancialRecoveryInr: foodSafetyHold ? 0 : optMap.CONTINUE_TRANSPORT.expectedNetRecoveryInr,
      estimatedLossAvoidedInr: dq.recommendManualInspection ? Math.round(economics.fullCargoValueInr * 0.15) : 0,
      additionalOperationalCostInr: 350,
      timeRequiredHours: 0.4,
      riskLevel: foodSafetyHold ? 'CRITICAL' : dq.grade === 'POOR' ? 'HIGH' : 'LOW',
      confidenceScore: 92,
      dataFreshness: dq.dataFreshness,
      feasible: true,
      foodSafetyAllowed: true,
      targetName: 'QA Inspector / Checkpoint',
      scoreBoost: foodSafetyHold ? 999999 : dq.recommendManualInspection ? 65000 : -25000
    }
  ];

  candidates.sort((a, b) => {
    if (a.foodSafetyAllowed !== b.foodSafetyAllowed) return a.foodSafetyAllowed ? -1 : 1;
    const scoreA = a.expectedFinancialRecoveryInr + a.scoreBoost;
    const scoreB = b.expectedFinancialRecoveryInr + b.scoreBoost;
    return scoreB - scoreA;
  });

  const rankedRecommendations = candidates.map((c, idx) => ({
    rank: idx + 1,
    ...c
  }));

  const topRecommendation = rankedRecommendations[0];

  return {
    shipment,
    commodityProfile: profile,
    prediction,
    dataQuality: dq,
    coolerHealth: recommendation?.coolerHealth || null,
    openAlerts: latestAlert,
    foodSafetyHold,
    foodSafetyDisclaimer:
      prediction.foodSafetyDisclaimer ||
      'Quality degradation estimate only. Do NOT use AI predictions alone to certify food safety.',
    topRecommendation,
    recommendations: rankedRecommendations,
    economicComparison: economics,
    nearbyBuyers: eligibleBuyers.slice(0, 6),
    rejectedBuyers: rejectedReasons,
    outcomes,
    isDemoData: Boolean(shipment.isDemoData)
  };
}

async function approveShipmentDecision({ shipmentId, actionCode, targetName = '', decisionStatus = 'APPROVED', notes = '', actor }) {
  if (!actor) throw new AppError('Authentication required to approve or reject decisions', 401, 'UNAUTHORIZED');
  if (!DECISION_ACTIONS.includes(actionCode)) {
    throw new AppError(`Invalid decision actionCode: ${actionCode}`, 400, 'INVALID_ACTION');
  }

  const analysis = await analyzeShipmentDecision(shipmentId);
  const chosen = analysis.recommendations.find((r) => r.actionCode === actionCode) || analysis.topRecommendation;

  if (analysis.foodSafetyHold && !chosen.foodSafetyAllowed && decisionStatus === 'APPROVED') {
    throw new AppError(
      'Food-safety guardrail active: critical excursion cargo requires manual quality inspection before commercial sale.',
      400,
      'FOOD_SAFETY_HOLD'
    );
  }

  const outcome = await DecisionOutcome.create({
    shipmentId: analysis.shipment._id,
    shipmentCode: analysis.shipment.shipmentCode,
    commodityName: analysis.shipment.commodityName,
    recommendedAction: analysis.topRecommendation.actionCode,
    userApprovedAction: decisionStatus === 'REJECTED' ? null : actionCode,
    decisionStatus: decisionStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED',
    actualActionTaken: decisionStatus === 'REJECTED' ? `Rejected ${actionCode}` : actionCode,
    quantityOriginal: analysis.shipment.quantity,
    estimatedRecoveryInr: chosen.expectedFinancialRecoveryInr,
    estimatedLossAvoidedInr: chosen.estimatedLossAvoidedInr,
    estimatedOperationalCostInr: chosen.additionalOperationalCostInr,
    selectedTargetName: targetName || chosen.targetName || '',
    confidenceScore: chosen.confidenceScore,
    foodSafetyFlagged: analysis.foodSafetyHold,
    approvedBy: actor._id,
    approvedAt: new Date(),
    notes,
    isDemoData: Boolean(analysis.shipment.isDemoData),
    isSimulatedEstimateOnly: Boolean(analysis.shipment.isDemoData)
  });

  await Recommendation.updateMany(
    { shipmentId: analysis.shipment._id, status: 'active' },
    { $set: { status: decisionStatus === 'REJECTED' ? 'dismissed' : 'acted' } }
  );

  // If approved for buyer redirect or cold storage, update shipment state cleanly
  const shipment = await Shipment.findById(analysis.shipment._id);
  if (shipment && decisionStatus !== 'REJECTED') {
    if (['FIND_NEARBY_BUYERS', 'SELL_EARLY'].includes(actionCode) && analysis.nearbyBuyers[0]) {
      const b = analysis.nearbyBuyers[0];
      shipment.destination = { name: `${b.buyerName} (${b.city} — Rescue Redirect)`, lat: b.latitude, lng: b.longitude };
      shipment.status = shipment.isDemoData ? 'rescued_demo' : 'in_transit';
      shipment.recommendedRescueBuyerId = b.buyerId;
    } else if (actionCode === 'MOVE_TO_COLD_STORAGE') {
      shipment.status = shipment.isDemoData ? 'storage_requested' : 'at_storage';
    }
    await shipment.save();
  }

  await appendShipmentEvent({
    shipmentId: analysis.shipment._id,
    eventType: decisionStatus === 'REJECTED' ? 'DECISION_REJECTED' : 'DECISION_APPROVED',
    actorId: String(actor._id),
    actorRole: actor.role || 'farmer',
    provenance: 'VERIFIED_SYSTEM',
    eventData: {
      outcomeId: String(outcome._id),
      recommendedAction: analysis.topRecommendation.actionCode,
      selectedAction: actionCode,
      decisionStatus: outcome.decisionStatus,
      estimatedRecoveryInr: outcome.estimatedRecoveryInr
    }
  });

  return outcome;
}

async function recordOutcomeExecution({
  outcomeId,
  actualActionTaken,
  quantityRecovered,
  quantityDiscarded,
  actualSellingPricePerUnit,
  actualOperationalExpensesInr,
  notes = '',
  actor
}) {
  if (!actor) throw new AppError('Authentication required to log execution outcome', 401, 'UNAUTHORIZED');
  const outcome = await DecisionOutcome.findById(outcomeId);
  if (!outcome) throw new AppError('Decision outcome record not found', 404, 'OUTCOME_NOT_FOUND');

  const qtyRec = Number(quantityRecovered);
  const qtyDisc = Number(quantityDiscarded ?? Math.max(0, outcome.quantityOriginal - qtyRec));
  const unitPrice = Number(actualSellingPricePerUnit);
  const opCost = Number(actualOperationalExpensesInr || 0);
  const actualNetRecoveryInr = Math.max(0, Math.round(qtyRec * unitPrice - opCost));
  const estimatedBaseline = Math.max(0, outcome.estimatedRecoveryInr - outcome.estimatedLossAvoidedInr);
  const actualLossAvoidedInr = Math.max(0, actualNetRecoveryInr - estimatedBaseline);

  outcome.actualActionTaken = actualActionTaken || outcome.actualActionTaken || outcome.userApprovedAction || outcome.recommendedAction;
  outcome.quantityRecovered = qtyRec;
  outcome.quantityDiscarded = qtyDisc;
  outcome.actualSellingPricePerUnit = unitPrice;
  outcome.actualOperationalExpensesInr = opCost;
  outcome.actualNetRecoveryInr = actualNetRecoveryInr;
  outcome.actualLossAvoidedInr = actualLossAvoidedInr;
  outcome.decisionStatus = 'OUTCOME_LOGGED';
  outcome.outcomeRecordedBy = actor._id;
  outcome.outcomeRecordedAt = new Date();
  if (notes) outcome.notes = notes;
  await outcome.save();

  await appendShipmentEvent({
    shipmentId: outcome.shipmentId,
    eventType: 'DECISION_OUTCOME_RECORDED',
    actorId: String(actor._id),
    actorRole: actor.role || 'farmer',
    provenance: 'VERIFIED_SYSTEM',
    eventData: {
      outcomeId: String(outcome._id),
      quantityRecovered: qtyRec,
      quantityDiscarded: qtyDisc,
      actualNetRecoveryInr,
      estimatedRecoveryInr: outcome.estimatedRecoveryInr,
      disclaimer: 'User-reported outcome tracked against predicted estimates.'
    }
  });

  return outcome;
}

async function getDecisionIntelligenceDashboard(user = null) {
  const scope = {};
  if (!user) {
    scope.isDemoData = true;
  } else if (user.role === 'farmer') {
    scope.farmerId = user._id;
  } else if (user.role === 'transporter') {
    scope.transporterId = user._id;
  }

  const shipments = await Shipment.find(scope).sort({ updatedAt: -1 }).limit(30).lean();
  const ids = shipments.map((s) => s._id);

  const [alerts, devices, buyers, outcomes, facilities] = await Promise.all([
    Alert.find({ shipmentId: { $in: ids }, acknowledged: false }).sort({ createdAt: -1 }).limit(15).lean(),
    IoTDevice.find().lean(),
    DemoBuyer.find({ isDemoData: true }).lean(),
    DecisionOutcome.find({ shipmentId: { $in: ids } }).sort({ createdAt: -1 }).limit(15).lean(),
    ColdStorageFacility.find({ isAvailable: true }).lean()
  ]);

  const activeStatuses = ['created', 'in_transit', 'delayed', 'at_storage', 'rescue_recommended', 'storage_requested'];
  const activeShipments = shipments.filter((s) => activeStatuses.includes(s.status));
  const atRisk = shipments.filter((s) => ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel));
  const criticalAlerts = alerts.filter((a) => a.severity === 'CRITICAL').length;

  const shelfVals = shipments.map((s) => s.latestRemainingShelfLifeHours).filter((v) => typeof v === 'number');
  const avgRemainingShelfLifeHours = shelfVals.length
    ? Number((shelfVals.reduce((a, b) => a + b, 0) / shelfVals.length).toFixed(1))
    : 0;

  // Summarize decision analysis for up to top 8 active/at-risk shipments
  const prioritized = [...atRisk, ...activeShipments.filter((s) => !atRisk.some((r) => String(r._id) === String(s._id)))].slice(0, 8);
  const analyses = [];
  let totalFoodLossKg = 0;
  let totalFoodLossInr = 0;
  let totalRecoveryValueInr = 0;
  let activeRescueRecs = 0;
  let poorDataCount = 0;

  for (const s of prioritized) {
    try {
      const a = await analyzeShipmentDecision(s._id);
      const contOpt = a.economicComparison.options.find((o) => o.actionCode === 'CONTINUE_TRANSPORT');
      const sellOpt = a.economicComparison.options.find((o) => o.actionCode === 'SELL_EARLY');
      const bestB = a.nearbyBuyers?.[0] || null;
      analyses.push({
        shipmentId: s._id,
        shipmentCode: s.shipmentCode,
        commodityName: s.commodityName,
        quantity: s.quantity,
        unit: s.unit,
        status: s.status,
        riskLevel: s.currentRiskLevel,
        originName: s.origin?.name || '',
        destinationName: s.destination?.name || '',
        baselinePricePerUnit: s.baselinePricePerUnit || 0,
        remainingShelfLifeHours: a.prediction.remainingShelfLifeHours,
        spoilageProbabilityPct: a.prediction.spoilageProbabilityPct,
        freshnessTrend: a.prediction.freshnessTrend,
        dataQuality: a.dataQuality,
        foodSafetyHold: a.foodSafetyHold,
        topRecommendation: a.topRecommendation,
        sellEarlyRecoveryInr: sellOpt?.expectedNetRecoveryInr || 0,
        sellEarlyRevenueInr: sellOpt?.expectedSellingRevenueInr || 0,
        bestBuyer: bestB
          ? {
              buyerId: bestB._id,
              buyerName: bestB.buyerName,
              city: bestB.city,
              buyerType: bestB.buyerType,
              distanceKm: bestB.distanceKm,
              pricePerUnit: bestB.illustrativePricePerUnit,
              netRecoveryInr: bestB.netRecoveryInr
            }
          : null,
        nearbyBuyersCount: a.nearbyBuyers.length,
        isDemoData: Boolean(s.isDemoData)
      });
      totalFoodLossInr += contOpt?.estimatedSpoilageLossInr || 0;
      totalFoodLossKg += Number((((a.prediction.qualityDegradationPct || 0) / 100) * s.quantity).toFixed(1));
      totalRecoveryValueInr += a.topRecommendation?.expectedFinancialRecoveryInr || 0;
      if (['SELL_EARLY', 'FIND_NEARBY_BUYERS'].includes(a.topRecommendation?.actionCode)) activeRescueRecs += 1;
      if (a.dataQuality?.grade === 'POOR') poorDataCount += 1;
    } catch {
      // Skip shipments missing profile
    }
  }

  const loggedOutcomes = outcomes.filter((o) => o.decisionStatus === 'OUTCOME_LOGGED');
  const totalEstimatedAvoided = loggedOutcomes.reduce((sum, o) => sum + (o.estimatedLossAvoidedInr || 0), 0);
  const totalActualAvoided = loggedOutcomes.reduce((sum, o) => sum + (o.actualLossAvoidedInr || 0), 0);

  return {
    kpis: {
      totalActiveShipments: activeShipments.length,
      shipmentsAtRisk: atRisk.length,
      criticalAlerts,
      estimatedFoodLossKg: Number(totalFoodLossKg.toFixed(1)),
      estimatedFoodLossInr: Math.round(totalFoodLossInr),
      estimatedRecoveryValueInr: Math.round(totalRecoveryValueInr),
      avgRemainingShelfLifeHours,
      liveIotOnline: devices.filter((d) => d.status === 'online').length,
      liveIotOffline: devices.filter((d) => d.status === 'offline').length,
      poorDataQualityCount: poorDataCount,
      activeRescueRecommendations: activeRescueRecs,
      nearbyMarketOpportunities: buyers.filter((b) => b.marketStatus !== 'DEMO_FULL').length,
      compatibleColdStorageHubs: facilities.length
    },
    shipmentDecisions: analyses,
    nearbyBuyers: buyers.slice(0, 16),
    recentDecisions: outcomes,
    outcomeEvaluation: {
      trackedCount: loggedOutcomes.length,
      totalEstimatedLossAvoidedInr: totalEstimatedAvoided,
      totalActualLossAvoidedInr: totalActualAvoided,
      note: 'Estimated vs user-reported actuals (synthetic demo data labelled separately; never treat estimates as verified savings).'
    },
    disclaimer: 'All market values and recovery estimates are advisory; synthetic demo entities carry DEMO DATA labels.'
  };
}

module.exports = {
  analyzeShipmentDecision,
  approveShipmentDecision,
  recordOutcomeExecution,
  getDecisionIntelligenceDashboard
};
