const { seedDemoData } = require('../seed/demoSeeder');
const { DEMO_MARKET_PRICES } = require('../seed/demoMarkets');
const { resetDemoEnvironment } = require('../services/demoResetService');
const {
  getDemoBuyers,
  evaluateRescueForShipment,
  approveRescueTransaction,
  completeRescueTransaction,
  getDemoDashboardData
} = require('../services/demoDataService');
const {
  startDemoSimulation,
  pauseDemoSimulation,
  resumeDemoSimulation,
  accelerateDemoSimulation,
  getSimulationStatus,
  stepDemoSimulation,
  generateDemoScenario,
  switchDemoShipmentMode
} = require('../services/demoSimulationService');

async function getStatus(_req, res) {
  return res.json({ success: true, data: getSimulationStatus() });
}

async function loadDemo(_req, res, next) {
  try {
    const seedResult = await seedDemoData();
    const status = startDemoSimulation(1);
    return res.json({ success: true, data: { seedResult, simulation: status } });
  } catch (err) {
    return next(err);
  }
}

async function pauseDemo(_req, res) {
  return res.json({ success: true, data: pauseDemoSimulation() });
}

async function resumeDemo(_req, res) {
  return res.json({ success: true, data: resumeDemoSimulation() });
}

async function resetDemo(_req, res, next) {
  try {
    pauseDemoSimulation();
    const result = await resetDemoEnvironment();
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function stepDemo(req, res, next) {
  try {
    const result = await stepDemoSimulation({
      injectEvent: req.body?.injectEvent || null,
      shipmentCode: req.body?.shipmentCode || null
    });
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function accelerateDemo(req, res) {
  const speed = Number(req.body?.speedMultiplier || 3);
  return res.json({ success: true, data: accelerateDemoSimulation(speed) });
}

async function createScenario(req, res, next) {
  try {
    const shipment = await generateDemoScenario(req.body || {});
    return res.status(201).json({ success: true, data: shipment });
  } catch (err) {
    return next(err);
  }
}

async function switchMode(req, res, next) {
  try {
    const shipment = await switchDemoShipmentMode(req.params.id, req.body?.monitoringMode);
    return res.json({ success: true, data: shipment });
  } catch (err) {
    return next(err);
  }
}

async function listDemoBuyers(req, res, next) {
  try {
    const buyers = await getDemoBuyers(req.query);
    return res.json({
      success: true,
      data: buyers,
      disclaimer: 'Fictional demo businesses; illustrative pricing requires verified buyer quotation.'
    });
  } catch (err) {
    return next(err);
  }
}

async function listDemoMarkets(_req, res) {
  return res.json({
    success: true,
    data: DEMO_MARKET_PRICES,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration ranges, not live market prices.'
  });
}

async function getRescueEvaluation(req, res, next) {
  try {
    const data = await evaluateRescueForShipment(req.params.shipmentId);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function approveRescue(req, res, next) {
  try {
    const data = await approveRescueTransaction({
      shipmentId: req.params.shipmentId,
      offerId: req.body.offerId,
      actor: req.user
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function completeRescue(req, res, next) {
  try {
    const data = await completeRescueTransaction({
      shipmentId: req.params.shipmentId,
      actor: req.user
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getDemoDashboard(_req, res, next) {
  try {
    const data = await getDemoDashboardData();
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStatus,
  loadDemo,
  pauseDemo,
  resumeDemo,
  resetDemo,
  stepDemo,
  accelerateDemo,
  createScenario,
  switchMode,
  listDemoBuyers,
  listDemoMarkets,
  getRescueEvaluation,
  approveRescue,
  completeRescue,
  getDemoDashboard
};
