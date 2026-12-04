const express = require('express');
const decisionController = require('../controllers/decisionController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

// Demo/read-only decision intelligence overview or authenticated user-scoped view
router.get('/dashboard', (req, res, next) => {
  if (req.headers.authorization) return authenticateJwt(req, res, next);
  return next();
}, decisionController.dashboard);

router.get('/shipment/:shipmentId', (req, res, next) => {
  if (req.headers.authorization) return authenticateJwt(req, res, next);
  return next();
}, decisionController.analyzeShipment);

router.post(
  '/shipment/:shipmentId/approve',
  authenticateJwt,
  requireRole('farmer', 'transporter', 'warehouse_operator', 'admin'),
  validate(decisionController.approveSchema),
  decisionController.approveDecision
);

router.post(
  '/outcomes/:outcomeId/record',
  authenticateJwt,
  requireRole('farmer', 'transporter', 'warehouse_operator', 'admin'),
  validate(decisionController.recordOutcomeSchema),
  decisionController.recordOutcome
);

module.exports = router;
