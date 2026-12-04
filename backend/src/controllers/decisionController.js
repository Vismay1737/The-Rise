const mongoose = require('mongoose');
const { z } = require('zod');
const { Shipment } = require('../models/Shipment');
const { DecisionOutcome, DECISION_ACTIONS } = require('../models/DecisionOutcome');
const { assertShipmentAccess } = require('../utils/shipmentAccess');
const {
  analyzeShipmentDecision,
  approveShipmentDecision,
  recordOutcomeExecution,
  getDecisionIntelligenceDashboard
} = require('../services/decisionEngineService');
const AppError = require('../utils/AppError');

const approveSchema = z.object({
  actionCode: z.enum(DECISION_ACTIONS),
  decisionStatus: z.enum(['APPROVED', 'REJECTED']).default('APPROVED'),
  targetName: z.string().max(140).optional().default(''),
  notes: z.string().max(500).optional().default('')
});

const recordOutcomeSchema = z.object({
  actualActionTaken: z.string().trim().min(2).max(160).optional(),
  quantityRecovered: z.number().min(0),
  quantityDiscarded: z.number().min(0).optional(),
  actualSellingPricePerUnit: z.number().min(0),
  actualOperationalExpensesInr: z.number().min(0).default(0),
  notes: z.string().max(500).optional().default('')
});

async function dashboard(req, res, next) {
  try {
    const data = await getDecisionIntelligenceDashboard(req.user || null);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function findShipmentByIdOrCode(idOrCode) {
  if (mongoose.isValidObjectId(idOrCode)) {
    return Shipment.findById(idOrCode);
  }
  return Shipment.findOne({ shipmentCode: idOrCode });
}

async function analyzeShipment(req, res, next) {
  try {
    const shipment = await findShipmentByIdOrCode(req.params.shipmentId);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    if (!shipment.isDemoData) {
      if (!req.user) return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      assertShipmentAccess(req.user, shipment);
    }
    const refresh = req.query.refresh === 'true';
    const data = await analyzeShipmentDecision(shipment._id, { refresh });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function approveDecision(req, res, next) {
  try {
    const shipment = await findShipmentByIdOrCode(req.params.shipmentId);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const data = await approveShipmentDecision({
      shipmentId: shipment._id,
      ...req.body,
      actor: req.user
    });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function recordOutcome(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.outcomeId)) {
      return next(new AppError('Invalid outcome ID', 400, 'INVALID_OUTCOME_ID'));
    }
    const existingOutcome = await DecisionOutcome.findById(req.params.outcomeId).lean();
    if (!existingOutcome) {
      return next(new AppError('Decision outcome record not found', 404, 'OUTCOME_NOT_FOUND'));
    }
    const shipment = await Shipment.findById(existingOutcome.shipmentId);
    if (!shipment) {
      return next(new AppError('Associated shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    }
    assertShipmentAccess(req.user, shipment);

    const data = await recordOutcomeExecution({
      outcomeId: req.params.outcomeId,
      ...req.body,
      actor: req.user
    });
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  approveSchema,
  recordOutcomeSchema,
  dashboard,
  analyzeShipment,
  approveDecision,
  recordOutcome
};
