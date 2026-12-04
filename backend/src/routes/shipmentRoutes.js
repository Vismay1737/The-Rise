const express = require('express');
const shipmentController = require('../controllers/shipmentController');
const intelligenceController = require('../controllers/intelligenceController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createShipmentSchema,
  updateShipmentSchema,
  locationUpdateSchema
} = require('../validators/shipmentValidators');

const router = express.Router();

router.use(authenticateJwt);

router.post('/', requireRole('farmer', 'admin'), validate(createShipmentSchema), shipmentController.createShipment);
router.get('/', shipmentController.listShipments);
router.get('/:id', shipmentController.getShipment);
router.patch(
  '/:id',
  requireRole('farmer', 'transporter', 'admin'),
  validate(updateShipmentSchema),
  shipmentController.updateShipment
);
router.post(
  '/:id/location',
  requireRole('farmer', 'transporter', 'admin'),
  validate(locationUpdateSchema),
  shipmentController.updateLocation
);
router.get('/:id/timeline', shipmentController.getTimeline);
router.get('/:id/readings', shipmentController.getReadings);
router.get('/:id/environment', shipmentController.getEnvironment);
router.post(
  '/:id/environment/refresh',
  requireRole('farmer', 'transporter', 'admin'),
  shipmentController.refreshEnvironment
);
router.get('/:id/predictions', shipmentController.getShipmentPredictions);
router.get('/:id/recommendations', shipmentController.getShipmentRecommendations);
router.get('/:id/cooler-health', intelligenceController.getCoolerHealth);
router.get('/:id/voi', intelligenceController.getVoiAnalysis);
router.get('/:id/pricing', intelligenceController.getShipmentPricing);
router.get('/:id/records', shipmentController.getShipmentRecords);
router.post('/:id/records/verify', shipmentController.verifyShipmentRecords);
router.get('/:id/trust-report', shipmentController.getTrustReport);

module.exports = router;
