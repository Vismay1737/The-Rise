const express = require('express');
const rateLimit = require('express-rate-limit');
const monitoringController = require('../controllers/monitoringController');
const { authenticateDevice } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { sensorIngestSchema, sensorBatchIngestSchema } = require('../validators/shipmentValidators');

const router = express.Router();

const ingestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
});

router.post(
  '/ingest',
  ingestLimiter,
  authenticateDevice,
  validate(sensorIngestSchema),
  monitoringController.ingestReading
);

router.post(
  '/ingest-batch',
  ingestLimiter,
  authenticateDevice,
  validate(sensorBatchIngestSchema),
  monitoringController.ingestBatch
);

module.exports = router;
