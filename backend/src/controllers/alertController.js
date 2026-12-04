const { Alert } = require('../models/Alert');
const { Shipment } = require('../models/Shipment');
const { assertShipmentAccess } = require('../utils/shipmentAccess');
const { appendShipmentEvent } = require('../services/cryptoRecordService');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function listAlerts(req, res, next) {
  try {
    const filter = {};
    if (req.query.severity) filter.severity = req.query.severity;
    if (req.query.acknowledged !== undefined) {
      filter.acknowledged = req.query.acknowledged === 'true';
    }
    if (req.query.shipmentId) filter.shipmentId = req.query.shipmentId;

    if (req.user.role === 'farmer' || req.user.role === 'transporter') {
      const roleFilter =
        req.user.role === 'farmer' ? { farmerId: req.user._id } : { transporterId: req.user._id };
      const shipmentIds = await Shipment.find(roleFilter).distinct('_id');
      filter.shipmentId = req.query.shipmentId
        ? shipmentIds.some((id) => String(id) === String(req.query.shipmentId))
          ? req.query.shipmentId
          : null
        : { $in: shipmentIds };
    }

    const alerts = await Alert.find(filter)
      .populate('shipmentId', 'shipmentCode commodityName status')
      .populate('acknowledgedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(100);

    return res.json({ success: true, data: alerts });
  } catch (err) {
    return next(err);
  }
}

async function acknowledgeAlert(req, res, next) {
  try {
    const alert = await Alert.findById(req.params.id);
    if (!alert) return next(new AppError('Alert not found', 404, 'ALERT_NOT_FOUND'));

    const shipment = await Shipment.findById(alert.shipmentId);
    if (shipment) assertShipmentAccess(req.user, shipment);

    alert.acknowledged = true;
    alert.acknowledgedBy = req.user._id;
    alert.acknowledgedAt = new Date();
    await alert.save();

    if (shipment) {
      await appendShipmentEvent({
        shipmentId: shipment._id,
        eventType: 'ALERT_ACKNOWLEDGED',
        actorId: String(req.user._id),
        actorRole: req.user.role,
        provenance: 'VERIFIED_SYSTEM',
        eventData: { alertId: String(alert._id), alertType: alert.type, severity: alert.severity }
      });
    }

    await recordAudit({
      req,
      actor: req.user,
      action: 'ALERT_ACKNOWLEDGED',
      resourceType: 'Alert',
      resourceId: alert._id
    });

    return res.json({ success: true, data: alert });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAlerts,
  acknowledgeAlert
};
