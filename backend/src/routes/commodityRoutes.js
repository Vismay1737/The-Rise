const express = require('express');
const commodityController = require('../controllers/commodityController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createCommoditySchema, updateCommoditySchema } = require('../validators/commodityValidators');

const router = express.Router();

router.use(authenticateJwt);
router.get('/', commodityController.listCommodities);
router.get('/:id', commodityController.getCommodity);
router.post('/', requireRole('admin'), validate(createCommoditySchema), commodityController.createCommodity);
router.patch('/:id', requireRole('admin'), validate(updateCommoditySchema), commodityController.updateCommodity);

module.exports = router;
