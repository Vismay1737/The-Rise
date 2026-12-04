const express = require('express');
const { getDbStatus } = require('../config/db');
const { checkAiHealth } = require('../services/aiClient');

const router = express.Router();

router.get('/', async (_req, res) => {
  const database = getDbStatus();
  const aiService = await checkAiHealth();
  const healthy = database.connected && aiService.reachable;

  res.status(200).json({
    success: true,
    data: {
      service: 'cold-sight-backend',
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dependencies: {
        database,
        aiService
      }
    }
  });
});

module.exports = router;
