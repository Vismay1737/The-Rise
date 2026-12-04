const mongoose = require('mongoose');

const EVENT_PROVENANCES = [
  'VERIFIED_SYSTEM',
  'IOT_MEASURED',
  'IOT_SIMULATED',
  'AI_GENERATED',
  'EXTERNAL_ESTIMATE'
];

const shipmentEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    sequenceNumber: { type: Number, required: true, min: 1 },
    eventType: { type: String, required: true, trim: true },
    timestamp: { type: Date, required: true },
    actorId: { type: String, required: true },
    actorRole: { type: String, required: true },
    provenance: { type: String, enum: EVENT_PROVENANCES, default: 'VERIFIED_SYSTEM' },
    isDemoData: { type: Boolean, default: false, index: true },
    eventData: { type: mongoose.Schema.Types.Mixed, required: true },
    previousEventHash: { type: String, required: true },
    currentEventHash: { type: String, required: true },
    signature: { type: String, required: true },
    signingKeyId: { type: String, required: true }
  },
  { timestamps: true }
);

shipmentEventSchema.index({ shipmentId: 1, sequenceNumber: 1 }, { unique: true });

module.exports = {
  ShipmentEvent: mongoose.model('ShipmentEvent', shipmentEventSchema),
  EVENT_PROVENANCES
};
