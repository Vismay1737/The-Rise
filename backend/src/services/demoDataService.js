const { Shipment } = require('../models/Shipment');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { Alert } = require('../models/Alert');
const { IoTDevice } = require('../models/IoTDevice');
const { ColdStorageFacility } = require('../models/ColdStorageFacility');
const { DemoBuyer } = require('../models/DemoBuyer');
const { RescueOffer } = require('../models/RescueOffer');
const { AuditLog } = require('../models/AuditLog');
const { DEMO_MARKET_PRICES } = require('../seed/demoMarkets');
const { evaluateRescueBuyers, haversineKm } = require('../seed/demoOffers');
const { appendShipmentEvent } = require('./cryptoRecordService');
const AppError = require('../utils/AppError');

async function getDemoBuyers(filters = {}) {
  const query = { isDemoData: true };
  if (filters.category) query.category = filters.category;
  if (filters.commodity) {
    query.acceptedCommodities = { $regex: new RegExp(filters.commodity, 'i') };
  }
  if (filters.minCapacity) {
    query.availableCapacityKg = { $gte: Number(filters.minCapacity) };
  }
  if (filters.availableOnly === 'true') {
    query.marketStatus = { $ne: 'DEMO_FULL' };
  }

  let buyers = await DemoBuyer.find(query).sort({ illustrativePricePerKg: -1 }).lean();

  if (filters.maxDistanceKm && filters.lat && filters.lng) {
    const refLat = Number(filters.lat);
    const refLng = Number(filters.lng);
    const maxD = Number(filters.maxDistanceKm);
    buyers = buyers
      .map((b) => ({ ...b, distanceKm: haversineKm(refLat, refLng, b.latitude, b.longitude) }))
      .filter((b) => b.distanceKm <= maxD);
  }

  return buyers;
}

async function evaluateRescueForShipment(shipmentId) {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  if (!shipment.isDemoData) {
    throw new AppError('Demo Rescue Engine only operates on isolated demo shipments', 400, 'DEMO_ISOLATION_VIOLATION');
  }

  const [latestLoc, buyers, existingOffers] = await Promise.all([
    ShipmentLocation.findOne({ shipmentId: shipment._id }).sort({ recordedAt: -1 }).lean(),
    DemoBuyer.find({ isDemoData: true }).lean(),
    RescueOffer.find({ shipmentId: shipment._id }).sort({ potentialRecoveryValue: -1 }).lean()
  ]);

  const curLat = latestLoc?.lat ?? shipment.origin.lat;
  const curLng = latestLoc?.lng ?? shipment.origin.lng;
  const { eligible, rejectedReasons } = evaluateRescueBuyers(shipment, buyers, curLat, curLng);

  // Sync discovered offers if none approved/completed yet
  const locked = existingOffers.some((o) =>
    ['APPROVED_SIMULATED', 'REDIRECTED_SIMULATED', 'COMPLETED_SIMULATED'].includes(o.status)
  );
  let offers = existingOffers;
  if (!locked && eligible.length > 0) {
    await RescueOffer.deleteMany({ shipmentId: shipment._id, status: { $in: ['DISCOVERED', 'PENDING_APPROVAL'] } });
    const top = eligible.slice(0, 3);
    offers = [];
    for (const item of top) {
      offers.push(
        await RescueOffer.create({
          shipmentId: shipment._id,
          shipmentCode: shipment.shipmentCode,
          buyerId: item.buyerId,
          buyerName: item.buyerName,
          commodityName: shipment.commodityName,
          recoverableQuantity: item.recoverableQuantity,
          unit: shipment.unit,
          distanceKm: item.distanceKm,
          estimatedArrivalHours: item.estimatedArrivalHours,
          remainingQualityWindowHours: item.remainingQualityWindowHours,
          illustrativePricePerUnit: item.illustrativePricePerUnit,
          expectedQualityLossPct: item.expectedQualityLossPct,
          potentialRecoveryValue: item.potentialRecoveryValue,
          estimatedFinancialLossAvoided: item.estimatedFinancialLossAvoided,
          status: 'PENDING_APPROVAL',
          isSimulatedTransaction: true,
          isDemoData: true
        })
      );
    }
    shipment.rescueEligible = true;
    shipment.recommendedRescueBuyerId = top[0].buyerId;
    await shipment.save();
  }

  return {
    shipment,
    currentLocation: { lat: curLat, lng: curLng },
    offers,
    rejectedBuyers: rejectedReasons,
    disclaimer: 'SIMULATED TRANSACTION & ILLUSTRATIVE MARKET PRICE — actual purchasing prices require verified buyer quotations.'
  };
}

async function approveRescueTransaction({ shipmentId, offerId, actor }) {
  if (!actor) throw new AppError('Authentication required to approve rescue transaction', 401, 'UNAUTHORIZED');
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment || !shipment.isDemoData) {
    throw new AppError('Demo shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  }

  const offer = await RescueOffer.findOne({ _id: offerId, shipmentId: shipment._id });
  if (!offer) throw new AppError('Rescue offer not found for shipment', 404, 'OFFER_NOT_FOUND');

  const buyer = await DemoBuyer.findById(offer.buyerId);
  if (!buyer || buyer.availableCapacityKg < shipment.quantity) {
    throw new AppError('Buyer capacity no longer sufficient', 400, 'INSUFFICIENT_CAPACITY');
  }

  // Reject competing pending offers and approve selected offer
  await RescueOffer.updateMany(
    { shipmentId: shipment._id, _id: { $ne: offer._id } },
    { $set: { status: 'REJECTED' } }
  );

  offer.status = 'APPROVED_SIMULATED';
  offer.approvedBy = actor._id;
  offer.approvedAt = new Date();
  await offer.save();

  const previousDest = shipment.destination.name;
  shipment.destination = {
    name: `${buyer.buyerName} (${buyer.city} — Rescue Redirect)`,
    lat: buyer.latitude,
    lng: buyer.longitude
  };
  shipment.status = 'in_transit';
  shipment.recommendedRescueBuyerId = buyer._id;
  await shipment.save();

  for (const evt of [
    {
      eventType: 'RESCUE_APPROVED_SIMULATED',
      data: { offerId: String(offer._id), buyerName: buyer.buyerName, potentialRecoveryValue: offer.potentialRecoveryValue }
    },
    {
      eventType: 'SHIPMENT_REDIRECTED_SIMULATED',
      data: { fromDestination: previousDest, toDestination: shipment.destination.name }
    }
  ]) {
    const doc = await appendShipmentEvent({
      shipmentId: shipment._id,
      eventType: evt.eventType,
      actorId: String(actor._id),
      actorRole: actor.role,
      provenance: 'VERIFIED_SYSTEM',
      eventData: { ...evt.data, isDemoData: true, isSimulatedTransaction: true }
    });
    doc.isDemoData = true;
    await doc.save();
  }

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'RESCUE_APPROVED_SIMULATED',
    resourceType: 'RescueOffer',
    resourceId: String(offer._id),
    isDemoData: true,
    details: { shipmentCode: shipment.shipmentCode, buyerName: buyer.buyerName }
  });

  return { shipment, offer };
}

async function completeRescueTransaction({ shipmentId, actor }) {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment || !shipment.isDemoData) {
    throw new AppError('Demo shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  }

  const approvedOffer = await RescueOffer.findOne({
    shipmentId: shipment._id,
    status: { $in: ['APPROVED_SIMULATED', 'REDIRECTED_SIMULATED'] }
  });
  if (!approvedOffer) {
    throw new AppError('Cannot complete simulated rescue without an approved offer', 400, 'APPROVAL_REQUIRED');
  }

  approvedOffer.status = 'COMPLETED_SIMULATED';
  approvedOffer.completedAt = new Date();
  await approvedOffer.save();

  shipment.status = 'rescued_demo';
  shipment.actualArrivalAt = new Date();
  shipment.rescueEligible = false;
  await shipment.save();

  const doc = await appendShipmentEvent({
    shipmentId: shipment._id,
    eventType: 'RESCUE_DELIVERY_CONFIRMED_SIMULATED',
    actorId: String(actor?._id || 'SYSTEM_DEMO'),
    actorRole: actor?.role || 'farmer',
    provenance: 'VERIFIED_SYSTEM',
    eventData: {
      offerId: String(approvedOffer._id),
      buyerName: approvedOffer.buyerName,
      recoveryValueInr: approvedOffer.potentialRecoveryValue,
      isSimulatedTransaction: true
    }
  });
  doc.isDemoData = true;
  await doc.save();

  return { shipment, offer: approvedOffer };
}

/**
 * Compute all Demo Dashboard KPIs and Chart datasets strictly from persisted demo DB records.
 */
async function getDemoDashboardData() {
  const [shipments, alerts, devices, offers, readings, envReadings, locations, buyers, facilities] =
    await Promise.all([
      Shipment.find({ isDemoData: true }).sort({ shipmentCode: 1 }).lean(),
      Alert.find({ isDemoData: true }).populate('shipmentId', 'shipmentCode commodityName').sort({ createdAt: -1 }).lean(),
      IoTDevice.find({ isDemoData: true }).lean(),
      RescueOffer.find({ isDemoData: true }).lean(),
      SensorReading.find({ isDemoData: true }).sort({ recordedAt: 1 }).limit(120).lean(),
      EnvironmentalReading.find({ isDemoData: true }).sort({ recordedAt: 1 }).limit(60).lean(),
      ShipmentLocation.find({ isDemoData: true }).sort({ recordedAt: -1 }).lean(),
      DemoBuyer.find({ isDemoData: true }).lean(),
      ColdStorageFacility.find({ isDemoData: true }).lean()
    ]);

  const activeShipments = shipments.filter((s) => !['completed', 'cancelled'].includes(s.status));
  const atRiskShipments = shipments.filter((s) => ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel));
  const criticalTempEvents = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const activeSimDevices = devices.filter((d) => d.status === 'online').length;

  const activeOffers = offers.filter((o) => o.status !== 'REJECTED');
  // Take highest offer per shipment so recovery value isn't double-counted across alternatives
  const bestOfferByShipment = new Map();
  for (const o of activeOffers) {
    const prev = bestOfferByShipment.get(o.shipmentCode);
    if (!prev || o.potentialRecoveryValue > prev.potentialRecoveryValue) {
      bestOfferByShipment.set(o.shipmentCode, o);
    }
  }
  const bestOffers = Array.from(bestOfferByShipment.values());
  const potentialRecoveryValue = bestOffers.reduce((sum, o) => sum + (o.potentialRecoveryValue || 0), 0);
  const completedOffers = offers.filter((o) => o.status === 'COMPLETED_SIMULATED');
  const estimatedFoodLossAvoidedKg = completedOffers.reduce((sum, o) => sum + (o.recoverableQuantity || 0), 0) +
    bestOffers.filter((o) => o.status !== 'COMPLETED_SIMULATED').reduce((sum, o) => sum + (o.recoverableQuantity || 0), 0);
  const totalQuantityMonitored = shipments.reduce((sum, s) => sum + (s.quantity || 0), 0);

  const riskDistribution = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 };
  const commodityQuantity = {};
  for (const s of shipments) {
    if (riskDistribution[s.currentRiskLevel] !== undefined) {
      riskDistribution[s.currentRiskLevel] += 1;
    }
    commodityQuantity[s.commodityName] = (commodityQuantity[s.commodityName] || 0) + (s.quantity || 0);
  }

  const latestLocByShipment = new Map();
  for (const loc of locations) {
    const key = String(loc.shipmentId);
    if (!latestLocByShipment.has(key)) latestLocByShipment.set(key, loc);
  }

  return {
    label: 'DEMO DATA',
    metrics: {
      totalActiveShipments: activeShipments.length,
      shipmentsAtRisk: atRiskShipments.length,
      criticalTempEvents,
      activeSimulatedIotDevices: activeSimDevices,
      freshnessRescueRecommendations: bestOffers.length,
      potentialRecoveryValueInr: Math.round(potentialRecoveryValue),
      totalQuantityMonitored: Math.round(totalQuantityMonitored),
      estimatedFoodLossAvoidedKg: Number(estimatedFoodLossAvoidedKg.toFixed(1))
    },
    shipments: shipments.map((s) => ({
      ...s,
      latestLocation: latestLocByShipment.get(String(s._id)) || null
    })),
    alerts,
    devices,
    offers,
    buyers,
    facilities,
    marketPrices: DEMO_MARKET_PRICES,
    charts: {
      readings,
      envReadings,
      remainingShelfLife: shipments.map((s) => ({
        shipmentCode: s.shipmentCode,
        commodity: s.commodityName,
        hours: s.latestRemainingShelfLifeHours ?? 0,
        risk: s.currentRiskLevel
      })),
      riskDistribution,
      rescueRecommendations: bestOffers.map((o) => ({
        shipmentCode: o.shipmentCode,
        buyerName: o.buyerName,
        potentialRecoveryValue: o.potentialRecoveryValue,
        status: o.status
      })),
      commodityQuantity
    }
  };
}

module.exports = {
  getDemoBuyers,
  evaluateRescueForShipment,
  approveRescueTransaction,
  completeRescueTransaction,
  getDemoDashboardData
};
