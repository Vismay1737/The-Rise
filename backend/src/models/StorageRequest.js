const mongoose = require('mongoose');

const REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'];

const storageRequestSchema = new mongoose.Schema(
  {
    facilityId: { type: mongoose.Schema.Types.ObjectId, ref: 'ColdStorageFacility', required: true },
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', default: null },
    commodityName: { type: String, required: true, trim: true },
    requestedCapacityMt: { type: Number, required: true, min: 0.1 },
    startDate: { type: Date, required: true },
    durationDays: { type: Number, required: true, min: 1 },
    notes: { type: String, maxlength: 500, default: '' },
    status: { type: String, enum: REQUEST_STATUSES, default: 'pending' },
    isDemoData: { type: Boolean, default: false, index: true },
    operatorResponse: { type: String, maxlength: 500, default: '' }
  },
  { timestamps: true }
);

storageRequestSchema.index({ facilityId: 1, status: 1 });
storageRequestSchema.index({ farmerId: 1, createdAt: -1 });

module.exports = {
  StorageRequest: mongoose.model('StorageRequest', storageRequestSchema),
  REQUEST_STATUSES
};
