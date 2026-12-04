const { CommodityProfile } = require('../models/CommodityProfile');
const { ensureDefaultCommodities } = require('../seed/defaultCommodities');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function listCommodities(_req, res, next) {
  try {
    await ensureDefaultCommodities();
    const profiles = await CommodityProfile.find().sort({ category: 1, name: 1 });
    return res.json({ success: true, data: profiles });
  } catch (err) {
    return next(err);
  }
}

async function getCommodity(req, res, next) {
  try {
    const profile = await CommodityProfile.findById(req.params.id);
    if (!profile) return next(new AppError('Commodity profile not found', 404, 'NOT_FOUND'));
    return res.json({ success: true, data: profile });
  } catch (err) {
    return next(err);
  }
}

async function createCommodity(req, res, next) {
  try {
    const profile = await CommodityProfile.create({
      ...req.body,
      updatedBy: req.user._id
    });
    await recordAudit({
      req,
      actor: req.user,
      action: 'COMMODITY_CREATED',
      resourceType: 'CommodityProfile',
      resourceId: profile._id,
      statusCode: 201
    });
    return res.status(201).json({ success: true, data: profile });
  } catch (err) {
    return next(err);
  }
}

async function updateCommodity(req, res, next) {
  try {
    const profile = await CommodityProfile.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!profile) return next(new AppError('Commodity profile not found', 404, 'NOT_FOUND'));
    await recordAudit({
      req,
      actor: req.user,
      action: 'COMMODITY_UPDATED',
      resourceType: 'CommodityProfile',
      resourceId: profile._id
    });
    return res.json({ success: true, data: profile });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCommodities,
  getCommodity,
  createCommodity,
  updateCommodity
};
