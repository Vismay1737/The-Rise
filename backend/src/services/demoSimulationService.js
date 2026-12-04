const { Shipment } = require('../models/Shipment');
const { CommodityProfile } = require('../models/CommodityProfile');
const { IoTDevice } = require('../models/IoTDevice');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { DemoBuyer } = require('../models/DemoBuyer');
const { RescueOffer } = require('../models/RescueOffer');
const { evaluateReadingAndAlert } = require('./monitoringService');
const { runShipmentPrediction } = require('./predictionService');
const { evaluateRescueBuyers } = require('../seed/demoOffers');
const { appendShipmentEvent } = require('./cryptoRecordService');
const { seedDemoUsers } = require('../seed/demoUsers');
const { hashDeviceKey } = require('../middleware/auth');
const AppError = require('../utils/AppError');

// Deterministic Mulberry32 PRNG for repeatable demo ticks
function createSeededRng(seed = 20261204) {
  let t = seed >>> 0;
  return function next() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const simState = {
  running: false,
  paused: false,
  speedMultiplier: 1,
  tickCount: 0,
  lastTickAt: null,
  rng: createSeededRng(20261204),
  timer: null
};

function getIntervalMs() {
  return Math.max(700, Math.round(4000 / simState.speedMultiplier));
}

function scheduleNextTick() {
  if (simState.timer) {
    clearTimeout(simState.timer);
    simState.timer = null;
  }
  if (!simState.running || simState.paused) return;

  simState.timer = setTimeout(async () => {
    try {
      await stepDemoSimulation();
    } catch (err) {
      console.error('[DemoSim] Tick error:', err.message);
    } finally {
      scheduleNextTick();
    }
  }, getIntervalMs());

  // Prevent timer from keeping Jest/shutdown processes alive
  if (typeof simState.timer.unref === 'function') {
    simState.timer.unref();
  }
}

function startDemoSimulation(speedMultiplier = 1) {
  simState.running = true;
  simState.paused = false;
  simState.speedMultiplier = Math.max(1, Math.min(10, Number(speedMultiplier) || 1));
  scheduleNextTick();
  return getSimulationStatus();
}

function pauseDemoSimulation() {
  simState.paused = true;
  if (simState.timer) {
    clearTimeout(simState.timer);
    simState.timer = null;
  }
  return getSimulationStatus();
}

function resumeDemoSimulation() {
  simState.running = true;
  simState.paused = false;
  scheduleNextTick();
  return getSimulationStatus();
}

function stopDemoSimulation() {
  simState.running = false;
  simState.paused = false;
  simState.tickCount = 0;
  simState.rng = createSeededRng(20261204);
  if (simState.timer) {
    clearTimeout(simState.timer);
    simState.timer = null;
  }
  return getSimulationStatus();
}

function accelerateDemoSimulation(speedMultiplier) {
  simState.speedMultiplier = Math.max(1, Math.min(10, Number(speedMultiplier) || 2));
  if (simState.running && !simState.paused) {
    scheduleNextTick();
  }
  return getSimulationStatus();
}

function getSimulationStatus() {
  return {
    demoEnvironmentActive: true,
    running: simState.running,
    paused: simState.paused,
    speedMultiplier: simState.speedMultiplier,
    intervalMs: getIntervalMs(),
    tickCount: simState.tickCount,
    lastTickAt: simState.lastTickAt
  };
}

/**
 * Execute one deterministic simulation tick across active isDemoData shipments.
 */
async function stepDemoSimulation({ injectEvent = null, shipmentCode = null } = {}) {
  simState.tickCount += 1;
  simState.lastTickAt = new Date().toISOString();
  const tick = simState.tickCount;

  const shipQuery = {
    isDemoData: true,
    status: { $nin: ['completed', 'cancelled', 'rescued_demo'] }
  };
  if (shipmentCode) shipQuery.shipmentCode = shipmentCode;
  const shipments = await Shipment.find(shipQuery);

  const buyers = await DemoBuyer.find({ isDemoData: true }).lean();
  const updatedCodes = [];

  for (const shipment of shipments) {
    const profile = await CommodityProfile.findById(shipment.commodityProfileId);
    if (!profile) continue;

    if (injectEvent === 'delay') {
      shipment.delayMinutes = (shipment.delayMinutes || 0) + 90;
      shipment.status = 'delayed';
    } else if (injectEvent === 'normal' || injectEvent === 'recovery') {
      shipment.delayMinutes = 0;
      if (shipment.status === 'delayed') shipment.status = 'in_transit';
    }

    const latestLoc = await ShipmentLocation.findOne({ shipmentId: shipment._id })
      .sort({ recordedAt: -1 })
      .lean();

    const curLat = latestLoc?.lat ?? shipment.origin.lat;
    const curLng = latestLoc?.lng ?? shipment.origin.lng;

    // Smooth GPS step toward destination unless gps_loss injected
    const simulateGpsLoss =
      injectEvent === 'gps_loss' &&
      (shipmentCode ? shipment.shipmentCode === shipmentCode : shipment.shipmentCode === 'CS-1002');
    let nextLat = curLat;
    let nextLng = curLng;
    if (!simulateGpsLoss) {
      nextLat = Number((curLat + (shipment.destination.lat - curLat) * 0.12).toFixed(5));
      nextLng = Number((curLng + (shipment.destination.lng - curLng) * 0.12).toFixed(5));
      await ShipmentLocation.create({
        shipmentId: shipment._id,
        lat: nextLat,
        lng: nextLng,
        speedKmh: shipment.status === 'delayed' ? 28 : 48,
        delayMinutes: shipment.delayMinutes || 0,
        locationSource: shipment.monitoringMode === 'sensorless' ? 'ROUTE_INTERPOLATED' : 'GPS_SIMULATED',
        isDemoData: true,
        recordedAt: new Date()
      });
    }

    if (shipment.monitoringMode === 'sensorless') {
      const latestEnv = await EnvironmentalReading.findOne({ shipmentId: shipment._id })
        .sort({ recordedAt: -1 })
        .lean();
      const prevAmb = latestEnv?.ambientTempC ?? 31.5;
      const amb = Number((prevAmb + (simState.rng() - 0.42) * 0.8).toFixed(1));
      const estCargo = Number(
        (shipment.storageConfig.targetTempC + Math.max(0, amb - shipment.storageConfig.targetTempC) * 0.25).toFixed(2)
      );
      await EnvironmentalReading.create({
        shipmentId: shipment._id,
        location: { lat: nextLat, lng: nextLng },
        ambientTempC: amb,
        ambientHumidityPct: 72,
        weatherCondition: 'Simulated Coastal Heat Estimate',
        trafficDelayMinutes: shipment.delayMinutes || 45,
        estimatedCargoExposureTempC: estCargo,
        dataSource: 'SIMULATED_FALLBACK',
        isDemoData: true,
        providerName: 'COLD-SIGHT-DEMO-WEATHER',
        recordedAt: new Date()
      });

      const rem = Math.max(0.5, Number(((shipment.latestRemainingShelfLifeHours ?? 42) - 0.4).toFixed(1)));
      shipment.latestRemainingShelfLifeHours = rem;
      await shipment.save();
      updatedCodes.push(shipment.shipmentCode);
      continue;
    }

    // IoT simulated mode
    const device = shipment.deviceId ? await IoTDevice.findById(shipment.deviceId) : null;
    if (!device) continue;

    // Optional sensor disconnect / failure event
    if (
      ['sensor_disconnect', 'sensor_failure'].includes(injectEvent) &&
      (shipmentCode ? shipment.shipmentCode === shipmentCode : shipment.shipmentCode === 'CS-1001')
    ) {
      device.status = 'offline';
      await device.save();
      updatedCodes.push(shipment.shipmentCode);
      continue;
    }

    const latestReading = await SensorReading.findOne({ shipmentId: shipment._id })
      .sort({ recordedAt: -1 })
      .lean();
    const targetT = shipment.storageConfig.targetTempC;
    const prevT = latestReading?.temperatureC ?? targetT;
    const prevH = latestReading?.humidityPct ?? 85;
    let nextT = prevT;
    let doorOpen = false;

    if (injectEvent === 'critical') {
      nextT = Number(Math.max(profile.excursionThresholds.criticalTempC + 1.2, prevT + 3.8).toFixed(2));
      doorOpen = true;
    } else if (injectEvent === 'excursion' || (shipment.shipmentCode === 'CS-1002' && tick % 4 === 2)) {
      nextT = Number(Math.min(24, prevT + 2.4 + simState.rng() * 0.6).toFixed(2));
      doorOpen = tick % 4 === 2 || injectEvent === 'excursion';
    } else if (injectEvent === 'recovery' || injectEvent === 'normal' || shipment.shipmentCode === 'CS-1006') {
      nextT = Number((prevT + (targetT - prevT) * 0.45 + (simState.rng() - 0.5) * 0.2).toFixed(2));
    } else {
      // Gradual realistic drift around target or current trajectory
      const drift = shipment.currentRiskLevel === 'HIGH' ? 0.15 : (targetT - prevT) * 0.25;
      nextT = Number((prevT + drift + (simState.rng() - 0.5) * 0.35).toFixed(2));
    }

    const nextH = Number(Math.max(40, Math.min(98, prevH + (simState.rng() - 0.5) * 1.8)).toFixed(1));

    const reading = await SensorReading.create({
      shipmentId: shipment._id,
      deviceId: device._id,
      temperatureC: nextT,
      humidityPct: nextH,
      doorOpen,
      batteryPct: Math.max(20, (latestReading?.batteryPct ?? 95) - 0.2),
      recordedAt: new Date(),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_SHT31',
      isDemoData: true
    });

    device.status = 'online';
    device.lastSeenAt = new Date();
    await device.save();

    const alerts = await evaluateReadingAndAlert({ shipment, profile, reading });
    for (const al of alerts) {
      al.isDemoData = true;
      await al.save();
    }

    // Update shelf-life consumption proportional to Q10 multiplier (gentle on passive background ticks)
    const mult = Math.pow(profile.q10Factor, Math.max(-2, Math.min(4, (nextT - profile.referenceTempC) / 10)));
    const stepScale = injectEvent || shipmentCode ? 0.25 : 0.02;
    const dec = Number((stepScale * mult).toFixed(2));
    let rem = Math.max(0.5, Number(((shipment.latestRemainingShelfLifeHours ?? profile.baselineShelfLifeHours) - dec).toFixed(1)));
    if (injectEvent === 'critical') {
      rem = Math.min(rem, 8.5);
      shipment.delayMinutes = Math.max(shipment.delayMinutes || 0, 120);
      shipment.status = 'rescue_recommended';
    } else if (injectEvent === 'excursion' && rem > 16) {
      rem = Number((rem * 0.45).toFixed(1));
    } else if (injectEvent === 'normal') {
      rem = Math.max(rem, profile.baselineShelfLifeHours * 0.85);
    }
    shipment.latestRemainingShelfLifeHours = rem;

    if (nextT >= profile.excursionThresholds.criticalTempC || rem <= 10 || injectEvent === 'critical') {
      shipment.currentRiskLevel = 'CRITICAL';
      shipment.rescueEligible = true;
    } else if (nextT >= profile.excursionThresholds.warningTempC || rem <= 24 || (shipment.delayMinutes || 0) >= 90) {
      shipment.currentRiskLevel = 'HIGH';
      shipment.rescueEligible = true;
    } else if (nextT > profile.recommendedTempRange.max + 1.5) {
      shipment.currentRiskLevel = 'MODERATE';
    } else {
      shipment.currentRiskLevel = 'LOW';
    }
    await shipment.save();

    if (shipmentCode || injectEvent) {
      try {
        await runShipmentPrediction(shipment, null);
      } catch {
        // Non-fatal in unit tests where AI service might not be mounted
      }
    }

    // Auto-discover rescue offers if shipment turns HIGH/CRITICAL and has none yet
    if (shipment.rescueEligible) {
      const existingOffers = await RescueOffer.countDocuments({ shipmentId: shipment._id });
      if (existingOffers === 0 && buyers.length > 0) {
        const { eligible } = evaluateRescueBuyers(shipment, buyers, nextLat, nextLng);
        for (const item of eligible.slice(0, 3)) {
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
            transportCostInr: item.transportCostInr || 0,
            expectedQualityLossPct: item.expectedQualityLossPct,
            potentialRecoveryValue: item.potentialRecoveryValue,
            netRecoveryInr: item.netRecoveryInr || item.potentialRecoveryValue,
            estimatedFinancialLossAvoided: item.estimatedFinancialLossAvoided,
            status: 'DISCOVERED',
            isSimulatedTransaction: true,
            isDemoData: true
          });
        }
      }
    }

    updatedCodes.push(shipment.shipmentCode);
  }

  return {
    tickCount: simState.tickCount,
    updatedShipments: updatedCodes,
    timestamp: simState.lastTickAt
  };
}

async function generateDemoScenario({ commodityName = 'Tomato', monitoringMode = 'iot', excursionMode = false }) {
  const users = await seedDemoUsers();
  const profile =
    (await CommodityProfile.findOne({ name: new RegExp(commodityName, 'i') })) ||
    (await CommodityProfile.findOne());

  const existingCount = await Shipment.countDocuments({ isDemoData: true });
  const shipmentCode = `CS-${1010 + existingCount}`;

  let device = null;
  if (monitoringMode === 'iot') {
    device = await IoTDevice.create({
      deviceId: `ESP32-DEMO-${100 + existingCount}`,
      name: `Sim Node ${shipmentCode}`,
      apiKeyHash: hashDeviceKey('demo-sim-device-key-2026'),
      hardwareType: 'SIMULATOR',
      supportsDoorSensor: true,
      supportsGps: true,
      isSimulatedDevice: true,
      isDemoData: true,
      status: 'online',
      lastSeenAt: new Date(),
      ownerId: users.admin._id
    });
  }

  const initialTemp = excursionMode ? profile.excursionThresholds.warningTempC + 2.5 : profile.referenceTempC;
  const shipment = await Shipment.create({
    shipmentCode,
    commodityProfileId: profile._id,
    commodityName: profile.name,
    variety: profile.variety,
    quantity: 400,
    unit: profile.name.toLowerCase().includes('milk') ? 'litres' : 'kg',
    origin: { name: 'Udupi Co-op Yard (Demo)', lat: 13.3409, lng: 74.7421 },
    destination: { name: 'Mangaluru Central Hub (Demo)', lat: 12.9141, lng: 74.856 },
    dispatchAt: new Date(),
    expectedArrivalAt: new Date(Date.now() + 3 * 3600000),
    farmerId: users.farmer._id,
    transporterId: users.transporter._id,
    monitoringMode,
    deviceId: device?._id || null,
    storageConfig: { targetTempC: profile.referenceTempC, targetHumidityPct: 85 },
    baselinePricePerUnit: 35,
    currency: 'INR',
    status: excursionMode ? 'delayed' : 'in_transit',
    currentRiskLevel: excursionMode ? 'HIGH' : 'LOW',
    latestRemainingShelfLifeHours: excursionMode ? 8 : profile.baselineShelfLifeHours,
    rescueEligible: excursionMode,
    isDemoData: true,
    demoScenarioTag: 'GENERATED_DEMO_SCENARIO',
    notes: 'DEMO DATA: Generated scenario via live simulation controller.'
  });

  if (device) {
    device.assignedShipmentId = shipment._id;
    await device.save();
    await SensorReading.create({
      shipmentId: shipment._id,
      deviceId: device._id,
      temperatureC: initialTemp,
      humidityPct: 85,
      doorOpen: excursionMode,
      batteryPct: 96,
      recordedAt: new Date(),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_SHT31',
      isDemoData: true
    });
  }

  await ShipmentLocation.create({
    shipmentId: shipment._id,
    lat: shipment.origin.lat,
    lng: shipment.origin.lng,
    speedKmh: 44,
    locationSource: monitoringMode === 'iot' ? 'GPS_SIMULATED' : 'ROUTE_INTERPOLATED',
    isDemoData: true,
    recordedAt: new Date()
  });

  const evt = await appendShipmentEvent({
    shipmentId: shipment._id,
    eventType: 'DEMO_SCENARIO_GENERATED',
    actorId: String(users.admin._id),
    actorRole: 'admin',
    provenance: 'VERIFIED_SYSTEM',
    eventData: { shipmentCode, commodity: profile.name, monitoringMode, excursionMode, isDemoData: true }
  });
  evt.isDemoData = true;
  await evt.save();

  return shipment;
}

async function switchDemoShipmentMode(shipmentId, monitoringMode) {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment || !shipment.isDemoData) {
    throw new AppError('Demo shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  }
  if (!['iot', 'sensorless'].includes(monitoringMode)) {
    throw new AppError('Invalid monitoringMode (iot or sensorless)', 400, 'INVALID_MODE');
  }

  shipment.monitoringMode = monitoringMode;
  await shipment.save();

  const evt = await appendShipmentEvent({
    shipmentId: shipment._id,
    eventType: 'MONITORING_MODE_SWITCHED',
    actorId: 'DEMO_CONTROLLER',
    actorRole: 'system',
    provenance: 'VERIFIED_SYSTEM',
    eventData: { monitoringMode, isDemoData: true }
  });
  evt.isDemoData = true;
  await evt.save();

  return shipment;
}

module.exports = {
  startDemoSimulation,
  pauseDemoSimulation,
  resumeDemoSimulation,
  stopDemoSimulation,
  accelerateDemoSimulation,
  getSimulationStatus,
  stepDemoSimulation,
  generateDemoScenario,
  switchDemoShipmentMode
};
