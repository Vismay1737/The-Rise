const { Alert } = require('../models/Alert');
const { AuditLog } = require('../models/AuditLog');
const { appendShipmentEvent } = require('../services/cryptoRecordService');

async function seedTimelineForShipment({ shipment, actor, events }) {
  for (const evt of events) {
    const doc = await appendShipmentEvent({
      shipmentId: shipment._id,
      eventType: evt.eventType,
      actorId: String(actor?._id || 'SYSTEM_DEMO'),
      actorRole: actor?.role || 'system',
      provenance: evt.provenance || 'VERIFIED_SYSTEM',
      eventData: { ...evt.data, isDemoData: true },
      timestamp: evt.timestamp
    });
    doc.isDemoData = true;
    await doc.save();

    await AuditLog.create({
      actorId: actor?._id || null,
      actorRole: actor?.role || 'system',
      action: evt.eventType,
      resourceType: 'Shipment',
      resourceId: String(shipment._id),
      statusCode: 200,
      isDemoData: true,
      details: { shipmentCode: shipment.shipmentCode, ...evt.data }
    });
  }
}

async function createDemoAlert({ shipment, type, severity, title, message, triggerValue, thresholdValue, dataSource, acknowledged = false, acknowledgedBy = null, createdAt }) {
  return Alert.create({
    shipmentId: shipment._id,
    type,
    severity,
    title,
    message,
    triggerValue,
    thresholdValue,
    dataSource,
    isDemoData: true,
    acknowledged,
    acknowledgedBy: acknowledged ? acknowledgedBy : null,
    acknowledgedAt: acknowledged ? createdAt : null,
    createdAt
  });
}

module.exports = {
  seedTimelineForShipment,
  createDemoAlert
};
