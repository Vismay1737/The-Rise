const express = require('express');
const userController = require('../controllers/userController');
const { authenticateJwt, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { adminRoleSchema, adminStatusSchema } = require('../validators/authValidators');

const router = express.Router();

router.use(authenticateJwt);
router.get('/transporters', requireRole('farmer', 'admin'), userController.listTransporters);
router.get('/', requireRole('admin'), userController.listUsers);
router.patch('/:id/role', requireRole('admin'), validate(adminRoleSchema), userController.updateUserRole);
router.patch('/:id/status', requireRole('admin'), validate(adminStatusSchema), userController.updateUserStatus);

module.exports = router;
