const express = require('express');
const monitoringController = require('../controllers/monitoringController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { registerDeviceSchema } = require('../validators/shipmentValidators');

const router = express.Router();

router.use(authenticateJwt);
router.get('/', requireRole('farmer', 'transporter', 'admin'), monitoringController.listDevices);
router.post('/', requireRole('farmer', 'admin'), validate(registerDeviceSchema), monitoringController.registerDevice);

module.exports = router;
