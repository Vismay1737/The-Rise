const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { authenticateJwt } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateJwt);
router.get('/dashboard', analyticsController.getDashboardAnalytics);
router.get('/shipments', analyticsController.getShipmentAnalytics);
router.get('/export', analyticsController.exportAnalytics);

module.exports = router;
