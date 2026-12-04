const { getIllustrativePriceInfo } = require('../seed/demoMarkets');
const { haversineKm } = require('../seed/demoOffers');

const REEFER_COST_PER_KM_INR = 28;
const DISPATCH_FIXED_INR = 250;

/**
 * Compare financial recovery vs spoilage loss across options A/B/C/D transparently.
 */
function buildEconomicComparison({
  shipment,
  profile,
  prediction,
  currentLocation,
  eligibleBuyers,
  facilities
}) {
  const qty = Number(shipment.quantity || 500);
  const marketInfo = getIllustrativePriceInfo(shipment.commodityName || profile?.name || 'Tomato');
  const unitPrice = shipment.baselinePricePerUnit > 5 ? shipment.baselinePricePerUnit : marketInfo.currentIllustrativePrice;
  const fullCargoValue = Math.round(qty * unitPrice);

  const curLat = currentLocation?.lat ?? shipment.origin.lat;
  const curLng = currentLocation?.lng ?? shipment.origin.lng;
  const remainingDistKm = haversineKm(curLat, curLng, shipment.destination.lat, shipment.destination.lng);
  const delayHrs = (shipment.delayMinutes || 0) / 60;
  const remainingLifeHrs = Number(prediction?.remainingShelfLifeHours ?? shipment.latestRemainingShelfLifeHours ?? 48);
  const spoilageProb = Number(prediction?.spoilageProbabilityPct ?? 20);

  // A. Continue Transportation
  const contHours = Number((remainingDistKm / 42 + delayHrs).toFixed(2));
  const contLossFraction =
    contHours >= remainingLifeHrs
      ? Math.min(0.95, 0.55 + (spoilageProb / 200))
      : Math.min(0.85, (contHours / Math.max(1, remainingLifeHrs)) * (spoilageProb / 100 + 0.18));
  const contSpoilageLoss = Math.round(fullCargoValue * contLossFraction);
  const contRevenue = Math.max(0, fullCargoValue - contSpoilageLoss);
  const contTransport = Math.round(remainingDistKm * REEFER_COST_PER_KM_INR);
  const contNet = contRevenue - contTransport;

  // B. Reroute via Freshness-First / Shaded Corridor
  const rerouteDistKm = Number((remainingDistKm * 1.12).toFixed(1));
  const rerouteHours = Number((rerouteDistKm / 54 + Math.min(0.4, delayHrs * 0.25)).toFixed(2));
  const rerouteLossFraction = Math.min(0.75, contLossFraction * 0.62);
  const rerouteSpoilageLoss = Math.round(fullCargoValue * rerouteLossFraction);
  const rerouteRevenue = Math.max(0, fullCargoValue - rerouteSpoilageLoss);
  const rerouteTransport = Math.round(rerouteDistKm * REEFER_COST_PER_KM_INR + 300);
  const rerouteNet = rerouteRevenue - rerouteTransport;

  // C. Sell Early / Nearby Buyers (Freshness Rescue 2.0 best feasible buyer or discounted local lot)
  const topBuyer = eligibleBuyers?.[0] || null;
  const sellDistKm = topBuyer ? topBuyer.distanceKm : Math.max(8, Math.round(remainingDistKm * 0.28));
  const sellHours = topBuyer ? topBuyer.estimatedArrivalHours : Number((sellDistKm / 38 + 0.25).toFixed(2));
  const sellUnitPrice = topBuyer ? topBuyer.illustrativePricePerUnit : Math.round(unitPrice * (1 - marketInfo.suggestedRecoveryDiscountPct / 100));
  const sellSpoilagePct = topBuyer ? topBuyer.expectedQualityLossPct : Math.min(25, (sellHours / Math.max(1, remainingLifeHrs)) * 18);
  const sellRevenue = Math.round(qty * (1 - sellSpoilagePct / 180) * sellUnitPrice);
  const sellSpoilageLoss = Math.max(0, fullCargoValue - sellRevenue);
  const sellTransport = topBuyer ? topBuyer.transportCostInr : Math.round(sellDistKm * REEFER_COST_PER_KM_INR + DISPATCH_FIXED_INR);
  const sellNet = Math.max(0, sellRevenue - sellTransport);

  // D. Move to Alternative Cold Storage
  const compatibleFacility = (facilities || []).find((f) => {
    const capKg = (f.availableCapacityMt || 0) * 1000;
    const minT = f.temperatureRange?.min ?? 0;
    const maxT = f.temperatureRange?.max ?? 15;
    const targetT = shipment.storageConfig?.targetTempC ?? profile?.referenceTempC ?? 8;
    return f.isAvailable && capKg >= qty && targetT >= minT - 2 && targetT <= maxT + 2;
  }) || facilities?.[0] || null;

  const storDistKm = compatibleFacility
    ? haversineKm(curLat, curLng, compatibleFacility.location.lat, compatibleFacility.location.lng)
    : 18;
  const storHours = Number((storDistKm / 40 + 0.4).toFixed(2));
  const storLossFraction = Math.min(0.45, (storHours / Math.max(1, remainingLifeHrs)) * 0.35 + (spoilageProb / 400));
  const storSpoilageLoss = Math.round(fullCargoValue * storLossFraction);
  const storRevenue = Math.max(0, Math.round(fullCargoValue * 0.94 - storSpoilageLoss));
  const storTransport = Math.round(storDistKm * REEFER_COST_PER_KM_INR + DISPATCH_FIXED_INR);
  const rawRate = compatibleFacility?.rentalPricePerMtDay || 950;
  const inrRatePerMtDay = rawRate < 100 ? rawRate * 85 : rawRate;
  const storExpense = Math.round(Math.max(0.25, qty / 1000) * inrRatePerMtDay * 2);
  const storNet = Math.max(0, storRevenue - storTransport - storExpense);

  const baselineLossBaseline = Math.max(contNet, 0);

  const options = [
    {
      optionKey: 'A',
      actionCode: 'CONTINUE_TRANSPORT',
      label: 'Continue Transportation (Original Route)',
      targetName: shipment.destination.name,
      expectedSellingRevenueInr: contRevenue,
      transportCostInr: contTransport,
      storageCostInr: 0,
      estimatedSpoilageLossInr: contSpoilageLoss,
      expectedNetRecoveryInr: contNet,
      lossAvoidedVsBaselineInr: 0,
      timeRequiredHours: contHours,
      feasible: contHours <= remainingLifeHrs || remainingLifeHrs > 2,
      formulaNote: `Revenue (${qty}×₹${unitPrice} - spoilage ₹${contSpoilageLoss}) - Transport (${remainingDistKm}km × ₹${REEFER_COST_PER_KM_INR})`
    },
    {
      optionKey: 'B',
      actionCode: 'REROUTE_SHIPMENT',
      label: 'Reroute via Cooler Priority Corridor',
      targetName: `${shipment.destination.name} (Shaded Express)`,
      expectedSellingRevenueInr: rerouteRevenue,
      transportCostInr: rerouteTransport,
      storageCostInr: 0,
      estimatedSpoilageLossInr: rerouteSpoilageLoss,
      expectedNetRecoveryInr: rerouteNet,
      lossAvoidedVsBaselineInr: Math.max(0, rerouteNet - baselineLossBaseline),
      timeRequiredHours: rerouteHours,
      feasible: rerouteHours <= remainingLifeHrs,
      formulaNote: `Cooler corridor cuts delay/heat decay by ~38%; Transport (${rerouteDistKm}km × ₹${REEFER_COST_PER_KM_INR} + ₹300)`
    },
    {
      optionKey: 'C',
      actionCode: 'SELL_EARLY',
      label: topBuyer ? `Sell Early to ${topBuyer.buyerName}` : 'Sell Early at Nearest Wholesale Market',
      targetName: topBuyer ? `${topBuyer.buyerName} (${topBuyer.city})` : 'Nearest Regional Market',
      expectedSellingRevenueInr: sellRevenue,
      transportCostInr: sellTransport,
      storageCostInr: 0,
      estimatedSpoilageLossInr: sellSpoilageLoss,
      expectedNetRecoveryInr: sellNet,
      lossAvoidedVsBaselineInr: Math.max(0, sellNet - baselineLossBaseline),
      timeRequiredHours: sellHours,
      feasible: Boolean(topBuyer) || sellHours <= remainingLifeHrs,
      formulaNote: `${qty} ${shipment.unit} @ ₹${sellUnitPrice}/${shipment.unit} (${sellDistKm} km diversion, transport ₹${sellTransport})`
    },
    {
      optionKey: 'D',
      actionCode: 'MOVE_TO_COLD_STORAGE',
      label: compatibleFacility ? `Move to ${compatibleFacility.name}` : 'Move to Nearest Compatible Cold Storage',
      targetName: compatibleFacility ? `${compatibleFacility.name} (${compatibleFacility.location.city})` : 'Regional Chill Hub',
      expectedSellingRevenueInr: storRevenue,
      transportCostInr: storTransport,
      storageCostInr: storExpense,
      estimatedSpoilageLossInr: storSpoilageLoss,
      expectedNetRecoveryInr: storNet,
      lossAvoidedVsBaselineInr: Math.max(0, storNet - baselineLossBaseline),
      timeRequiredHours: storHours,
      feasible: Boolean(compatibleFacility) && storHours <= remainingLifeHrs,
      formulaNote: `2-day chill buffer ₹${storExpense} + diversion transport ₹${storTransport} preserves cargo quality`
    }
  ];

  const sortedFeasible = [...options].filter((o) => o.feasible).sort((a, b) => b.expectedNetRecoveryInr - a.expectedNetRecoveryInr);
  const bestOption = sortedFeasible[0] || [...options].sort((a, b) => b.expectedNetRecoveryInr - a.expectedNetRecoveryInr)[0];

  return {
    currency: 'INR',
    fullCargoValueInr: fullCargoValue,
    unitPriceInr: unitPrice,
    bestEconomicAction: bestOption.actionCode,
    options,
    disclaimer: 'ILLUSTRATIVE ECONOMIC MODEL — synthetic prices and logistics estimates for operational decision comparison only.'
  };
}

module.exports = {
  buildEconomicComparison
};
