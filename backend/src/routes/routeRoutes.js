const express = require('express');
const intelligenceController = require('../controllers/intelligenceController');
const { authenticateJwt } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(authenticateJwt);
router.post('/compare', validate(intelligenceController.routeCompareSchema), intelligenceController.compareRoutes);

module.exports = router;
