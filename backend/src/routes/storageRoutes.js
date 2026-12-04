const express = require('express');
const marketplaceController = require('../controllers/marketplaceController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(authenticateJwt);

router.get('/', marketplaceController.listFacilities);
router.post(
  '/',
  requireRole('warehouse_operator', 'admin'),
  validate(marketplaceController.createFacilitySchema),
  marketplaceController.createFacility
);
router.get('/requests', marketplaceController.listStorageRequests);
router.patch(
  '/requests/:requestId',
  requireRole('farmer', 'warehouse_operator', 'admin'),
  validate(marketplaceController.updateRequestSchema),
  marketplaceController.updateStorageRequestStatus
);
router.get('/:id', marketplaceController.getFacility);
router.patch(
  '/:id',
  requireRole('warehouse_operator', 'admin'),
  validate(marketplaceController.updateFacilitySchema),
  marketplaceController.updateFacility
);
router.post(
  '/:id/requests',
  requireRole('farmer', 'admin'),
  validate(marketplaceController.createRequestSchema),
  marketplaceController.createStorageRequest
);

module.exports = router;
