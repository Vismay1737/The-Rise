const mongoose = require('mongoose');

const STORAGE_TYPES = ['chilled', 'frozen', 'controlled_atmosphere'];

const coldStorageFacilitySchema = new mongoose.Schema(
  {
    operatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    location: {
      address: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    supportedCommodities: [{ type: String, trim: true }],
    storageType: { type: String, enum: STORAGE_TYPES, default: 'chilled' },
    temperatureRange: {
      min: { type: Number, required: true },
      max: { type: Number, required: true }
    },
    totalCapacityMt: { type: Number, required: true, min: 0.5 },
    availableCapacityMt: { type: Number, required: true, min: 0 },
    rentalPricePerMtDay: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD' },
    isAvailable: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false, index: true },
    contactInfo: {
      phone: { type: String, default: '' },
      email: { type: String, default: '' }
    }
  },
  { timestamps: true }
);

coldStorageFacilitySchema.index({ isAvailable: 1, supportedCommodities: 1 });
coldStorageFacilitySchema.index({ 'location.city': 1 });
coldStorageFacilitySchema.index({ operatorId: 1 });

module.exports = {
  ColdStorageFacility: mongoose.model('ColdStorageFacility', coldStorageFacilitySchema),
  STORAGE_TYPES
};
