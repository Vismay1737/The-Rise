const express = require('express');
const alertController = require('../controllers/alertController');
const { authenticateJwt } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateJwt);
router.get('/', alertController.listAlerts);
router.patch('/:id/acknowledge', alertController.acknowledgeAlert);

module.exports = router;
