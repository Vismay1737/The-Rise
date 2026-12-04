const express = require('express');
const demoController = require('../controllers/demoController');
const { authenticateJwt, requireRole } = require('../middleware/auth');

const router = express.Router();

// Read-only demo inspection & simulation controls for interactive demo UI
router.get('/status', demoController.getStatus);
router.get('/dashboard', demoController.getDemoDashboard);
router.get('/buyers', demoController.listDemoBuyers);
router.get('/markets', demoController.listDemoMarkets);
router.get('/rescue/:shipmentId', demoController.getRescueEvaluation);

// Simulation lifecycle controls
router.post('/load', demoController.loadDemo);
router.post('/pause', demoController.pauseDemo);
router.post('/resume', demoController.resumeDemo);
router.post('/reset', demoController.resetDemo);
router.post('/step', demoController.stepDemo);
router.post('/accelerate', demoController.accelerateDemo);
router.post('/scenario', demoController.createScenario);
router.post('/shipments/:id/mode', demoController.switchMode);

// Rescue transaction approval & completion require authenticated farmer/admin
router.post(
  '/rescue/:shipmentId/approve',
  authenticateJwt,
  requireRole('farmer', 'admin'),
  demoController.approveRescue
);
router.post(
  '/rescue/:shipmentId/complete',
  authenticateJwt,
  requireRole('farmer', 'transporter', 'admin'),
  demoController.completeRescue
);

module.exports = router;
