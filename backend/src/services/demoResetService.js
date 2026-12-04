const { Shipment } = require('../models/Shipment');
const { IoTDevice } = require('../models/IoTDevice');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { Alert } = require('../models/Alert');
const { Prediction } = require('../models/Prediction');
const { Recommendation } = require('../models/Recommendation');
const { ShipmentEvent } = require('../models/ShipmentEvent');
const { ColdStorageFacility } = require('../models/ColdStorageFacility');
const { StorageRequest } = require('../models/StorageRequest');
const { DemoBuyer } = require('../models/DemoBuyer');
const { RescueOffer } = require('../models/RescueOffer');
const { DecisionOutcome } = require('../models/DecisionOutcome');
const { AuditLog } = require('../models/AuditLog');
const { seedDemoData } = require('../seed/demoSeeder');

/**
 * Safely delete ONLY records marked isDemoData: true.
 * Never deletes or overwrites real user or production shipment records.
 */
async function resetDemoEnvironment() {
  const demoFilter = { isDemoData: true };

  const deletedCounts = await Promise.all([
    SensorReading.deleteMany(demoFilter),
    EnvironmentalReading.deleteMany(demoFilter),
    ShipmentLocation.deleteMany(demoFilter),
    Alert.deleteMany(demoFilter),
    Prediction.deleteMany(demoFilter),
    Recommendation.deleteMany(demoFilter),
    ShipmentEvent.deleteMany(demoFilter),
    RescueOffer.deleteMany(demoFilter),
    DecisionOutcome.deleteMany(demoFilter),
    StorageRequest.deleteMany(demoFilter),
    ColdStorageFacility.deleteMany(demoFilter),
    DemoBuyer.deleteMany(demoFilter),
    Shipment.deleteMany(demoFilter),
    IoTDevice.deleteMany(demoFilter),
    AuditLog.deleteMany(demoFilter)
  ]);

  const seedSummary = await seedDemoData();

  return {
    reset: true,
    removedCollections: deletedCounts.length,
    seedSummary,
    disclaimer: 'DEMO DATA RESET: Only isDemoData records were reset; real records remain untouched.'
  };
}

module.exports = {
  resetDemoEnvironment
};
