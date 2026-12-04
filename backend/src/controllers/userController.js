const { User } = require('../models/User');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const filter = {};
    if (req.query.role) filter.role = req.query.role;

    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: users.map((u) => u.toSafeJSON()),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
    });
  } catch (err) {
    return next(err);
  }
}

async function listTransporters(_req, res, next) {
  try {
    const transporters = await User.find({ role: 'transporter', isActive: true }).sort({ name: 1 });
    return res.json({
      success: true,
      data: transporters.map((u) => u.toSafeJSON())
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserRole(req, res, next) {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role: req.body.role },
      { new: true, runValidators: true }
    );
    if (!user) return next(new AppError('User not found', 404, 'USER_NOT_FOUND'));

    await recordAudit({
      req,
      actor: req.user,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'User',
      resourceId: user._id,
      details: { role: req.body.role }
    });

    return res.json({ success: true, data: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: req.body.isActive },
      { new: true, runValidators: true }
    );
    if (!user) return next(new AppError('User not found', 404, 'USER_NOT_FOUND'));

    await recordAudit({
      req,
      actor: req.user,
      action: 'USER_STATUS_UPDATED',
      resourceType: 'User',
      resourceId: user._id,
      details: { isActive: req.body.isActive }
    });

    return res.json({ success: true, data: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  listTransporters,
  updateUserRole,
  updateUserStatus
};
