const mongoose = require('mongoose');

const ENV_SOURCES = ['EXTERNAL_ESTIMATE', 'SIMULATED_FALLBACK'];

const environmentalReadingSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    ambientTempC: { type: Number, required: true },
    ambientHumidityPct: { type: Number, default: null },
    weatherCondition: { type: String, default: 'Unknown' },
    trafficDelayMinutes: { type: Number, default: 0, min: 0 },
    estimatedCargoExposureTempC: { type: Number, required: true },
    dataSource: { type: String, enum: ENV_SOURCES, required: true },
    isDemoData: { type: Boolean, default: false, index: true },
    providerName: { type: String, default: 'Open-Meteo' },
    disclaimer: {
      type: String,
      default: 'External weather estimate is NOT a direct measurement of internal cargo temperature.'
    },
    recordedAt: { type: Date, required: true }
  },
  { timestamps: true }
);

environmentalReadingSchema.index({ shipmentId: 1, recordedAt: -1 });

module.exports = {
  EnvironmentalReading: mongoose.model('EnvironmentalReading', environmentalReadingSchema),
  ENV_SOURCES
};
