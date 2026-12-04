const express = require('express');
const intelligenceController = require('../controllers/intelligenceController');
const { authenticateJwt } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(authenticateJwt);
router.post('/recommend', validate(intelligenceController.pricingSchema), intelligenceController.recommendPricing);

module.exports = router;
