const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { authenticateJwt, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateJwt, requireRole('admin'));
router.get('/audit-logs', analyticsController.getAuditLogs);
router.get('/health', analyticsController.getSystemHealth);

module.exports = router;
