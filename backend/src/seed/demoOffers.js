const { RescueOffer } = require('../models/RescueOffer');
const { getIllustrativePriceInfo } = require('./demoMarkets');

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.max(2, Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1)));
}

/**
 * Evaluate compatible demo buyers for a shipment:
 * Validates commodity compatibility, available capacity, arrival time <= usable quality window,
 * distance, and market availability.
 */
function evaluateRescueBuyers(shipment, buyers, currentLat, currentLng) {
  const qualityWindowHours = Math.max(0.5, shipment.latestRemainingShelfLifeHours ?? 4);
  const requiredKg = shipment.quantity;
  const marketInfo = getIllustrativePriceInfo(shipment.commodityName);

  const eligible = [];
  const rejectedReasons = [];

  for (const buyer of buyers) {
    const accepts = buyer.acceptedCommodities.some(
      (c) => c.toLowerCase() === shipment.commodityName.toLowerCase()
    );
    if (!accepts) continue;

    if (buyer.marketStatus === 'DEMO_FULL') {
      rejectedReasons.push({ buyerName: buyer.buyerName, reason: 'Buyer marked unavailable/full' });
      continue;
    }

    if (buyer.availableCapacityKg < requiredKg) {
      rejectedReasons.push({
        buyerName: buyer.buyerName,
        reason: `Insufficient capacity (${buyer.availableCapacityKg} kg < ${requiredKg} kg)`
      });
      continue;
    }

    const distanceKm = haversineKm(currentLat, currentLng, buyer.latitude, buyer.longitude);
    const estArrivalHours = Number((distanceKm / 38 + 0.15).toFixed(2));

    if (estArrivalHours > qualityWindowHours) {
      rejectedReasons.push({
        buyerName: buyer.buyerName,
        reason: `Arrival (${estArrivalHours}h) exceeds usable quality window (${qualityWindowHours}h)`
      });
      continue;
    }

    const qualityLossPct = Math.min(45, Number(((estArrivalHours / Math.max(1, qualityWindowHours)) * 22).toFixed(1)));
    const recoverableQty = Number((requiredKg * (1 - qualityLossPct / 200)).toFixed(1));
    const unitRescuePrice = Math.min(buyer.illustrativePricePerKg, marketInfo.maxPrice);
    const potentialRecoveryValue = Math.round(recoverableQty * unitRescuePrice);
    const transportCostInr = Math.round(distanceKm * 28 + 250);
    const netRecoveryInr = Math.max(0, potentialRecoveryValue - transportCostInr);
    const baselineValue = Math.round(requiredKg * marketInfo.currentIllustrativePrice);
    const estimatedFinancialLossAvoided = Math.min(baselineValue, netRecoveryInr);

    eligible.push({
      buyerId: buyer._id,
      buyerName: buyer.buyerName,
      category: buyer.category,
      city: buyer.city,
      latitude: buyer.latitude,
      longitude: buyer.longitude,
      availableCapacityKg: buyer.availableCapacityKg,
      distanceKm,
      estimatedArrivalHours: estArrivalHours,
      remainingQualityWindowHours: qualityWindowHours,
      illustrativePricePerUnit: unitRescuePrice,
      transportCostInr,
      expectedQualityLossPct: qualityLossPct,
      recoverableQuantity: recoverableQty,
      potentialRecoveryValue,
      netRecoveryInr,
      estimatedFinancialLossAvoided,
      currency: 'INR'
    });
  }

  eligible.sort((a, b) => b.netRecoveryInr - a.netRecoveryInr || a.distanceKm - b.distanceKm);
  return { eligible, rejectedReasons };
}

async function seedDemoOffers({ shipmentsByCode, buyers, farmer }) {
  const created = [];

  // Scenario 3: CS-1003 Mangoes (750 kg) — 3 illustrative market recommendations
  const cs1003 = shipmentsByCode['CS-1003'];
  if (cs1003) {
    const eval3 = evaluateRescueBuyers(cs1003, buyers, 12.92, 74.87);
    const top3 = eval3.eligible.slice(0, 3);
    for (const item of top3) {
      created.push(
        await RescueOffer.create({
          shipmentId: cs1003._id,
          shipmentCode: cs1003.shipmentCode,
          buyerId: item.buyerId,
          buyerName: item.buyerName,
          commodityName: cs1003.commodityName,
          recoverableQuantity: item.recoverableQuantity,
          unit: cs1003.unit,
          distanceKm: item.distanceKm,
          estimatedArrivalHours: item.estimatedArrivalHours,
          remainingQualityWindowHours: item.remainingQualityWindowHours,
          illustrativePricePerUnit: item.illustrativePricePerUnit,
          expectedQualityLossPct: item.expectedQualityLossPct,
          potentialRecoveryValue: item.potentialRecoveryValue,
          estimatedFinancialLossAvoided: item.estimatedFinancialLossAvoided,
          status: 'DISCOVERED',
          isSimulatedTransaction: true,
          isDemoData: true
        })
      );
    }
    if (top3[0]) {
      cs1003.rescueEligible = true;
      cs1003.recommendedRescueBuyerId = top3[0].buyerId;
      await cs1003.save();
    }
  }

  // Scenario 2: CS-1002 Fresh Fish (300 kg) — rescue recommendations discovered after critical excursion
  const cs1002 = shipmentsByCode['CS-1002'];
  if (cs1002) {
    const eval2 = evaluateRescueBuyers(cs1002, buyers, 12.9141, 74.856);
    for (const item of eval2.eligible.slice(0, 3)) {
      created.push(
        await RescueOffer.create({
          shipmentId: cs1002._id,
          shipmentCode: cs1002.shipmentCode,
          buyerId: item.buyerId,
          buyerName: item.buyerName,
          commodityName: cs1002.commodityName,
          recoverableQuantity: item.recoverableQuantity,
          unit: cs1002.unit,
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
    if (eval2.eligible[0]) {
      cs1002.rescueEligible = true;
      cs1002.recommendedRescueBuyerId = eval2.eligible[0].buyerId;
      await cs1002.save();
    }
  }

  // Scenario 5: CS-1005 Leafy Vegetables (250 kg) — Approved & Completed Simulated Rescue
  const cs1005 = shipmentsByCode['CS-1005'];
  if (cs1005) {
    const eval5 = evaluateRescueBuyers(cs1005, buyers, 12.9141, 74.856);
    const chosen = eval5.eligible[0];
    if (chosen) {
      created.push(
        await RescueOffer.create({
          shipmentId: cs1005._id,
          shipmentCode: cs1005.shipmentCode,
          buyerId: chosen.buyerId,
          buyerName: chosen.buyerName,
          commodityName: cs1005.commodityName,
          recoverableQuantity: chosen.recoverableQuantity,
          unit: cs1005.unit,
          distanceKm: chosen.distanceKm,
          estimatedArrivalHours: chosen.estimatedArrivalHours,
          remainingQualityWindowHours: chosen.remainingQualityWindowHours,
          illustrativePricePerUnit: chosen.illustrativePricePerUnit,
          expectedQualityLossPct: chosen.expectedQualityLossPct,
          potentialRecoveryValue: chosen.potentialRecoveryValue,
          estimatedFinancialLossAvoided: chosen.estimatedFinancialLossAvoided,
          status: 'COMPLETED_SIMULATED',
          approvedBy: farmer._id,
          approvedAt: new Date(Date.now() - 35 * 60000),
          completedAt: new Date(Date.now() - 10 * 60000),
          isSimulatedTransaction: true,
          isDemoData: true
        })
      );
      cs1005.recommendedRescueBuyerId = chosen.buyerId;
      await cs1005.save();
    }
  }

  return created;
}

module.exports = {
  haversineKm,
  evaluateRescueBuyers,
  seedDemoOffers
};
