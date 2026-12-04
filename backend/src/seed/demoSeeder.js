const bcrypt = require('bcryptjs');
const { User } = require('../models/User');
const { CommodityProfile } = require('../models/CommodityProfile');
const { IoTDevice } = require('../models/IoTDevice');
const { Shipment } = require('../models/Shipment');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { ColdStorageFacility } = require('../models/ColdStorageFacility');
const { StorageRequest } = require('../models/StorageRequest');
const { ensureDefaultCommodities } = require('./defaultCommodities');
const { hashDeviceKey } = require('../middleware/auth');
const { evaluateReadingAndAlert } = require('../services/monitoringService');
const { runShipmentPrediction } = require('../services/predictionService');
const { appendShipmentEvent } = require('../services/cryptoRecordService');

async function seedDemoData() {
  await ensureDefaultCommodities();

  const existingShipments = await Shipment.countDocuments();
  if (existingShipments > 0) {
    return { seeded: false, reason: 'Database already contains shipments' };
  }

  const demoPasswordHash = await bcrypt.hash('ColdSightDemo#2026', 10);

  const [farmer, transporter, operator, admin] = await Promise.all([
    User.findOneAndUpdate(
      { email: 'farmer@coldsight.demo' },
      {
        $setOnInsert: {
          name: 'Aarav Patel',
          email: 'farmer@coldsight.demo',
          passwordHash: demoPasswordHash,
          role: 'farmer',
          organization: 'GreenValley Agro Farms',
          phone: '+1-555-0101'
        }
      },
      { upsert: true, new: true }
    ),
    User.findOneAndUpdate(
      { email: 'transporter@coldsight.demo' },
      {
        $setOnInsert: {
          name: 'Elena Vance',
          email: 'transporter@coldsight.demo',
          passwordHash: demoPasswordHash,
          role: 'transporter',
          organization: 'FrostLine Logistics',
          phone: '+1-555-0102'
        }
      },
      { upsert: true, new: true }
    ),
    User.findOneAndUpdate(
      { email: 'warehouse@coldsight.demo' },
      {
        $setOnInsert: {
          name: 'Marcus Chen',
          email: 'warehouse@coldsight.demo',
          passwordHash: demoPasswordHash,
          role: 'warehouse_operator',
          organization: 'Metro Cold Hubs Inc.',
          phone: '+1-555-0103'
        }
      },
      { upsert: true, new: true }
    ),
    User.findOneAndUpdate(
      { email: 'admin@coldsight.demo' },
      {
        $setOnInsert: {
          name: 'System Administrator',
          email: 'admin@coldsight.demo',
          passwordHash: demoPasswordHash,
          role: 'admin',
          organization: 'COLD SIGHT Ops',
          phone: '+1-555-0100'
        }
      },
      { upsert: true, new: true }
    )
  ]);

  const tomatoProfile = await CommodityProfile.findOne({ name: 'Tomato' });
  const fishProfile = await CommodityProfile.findOne({ name: 'Fresh Fish' });
  const milkProfile = await CommodityProfile.findOne({ name: 'Chilled Pasteurized Milk' });

  const demoDeviceKey = 'demo-sim-device-key-2026';
  const [tomatoDevice, fishDevice] = await Promise.all([
    IoTDevice.create({
      deviceId: 'ESP32-SIM-TOMATO-01',
      name: 'Demo Simulator Node — Tomato Reefer',
      apiKeyHash: hashDeviceKey(demoDeviceKey),
      hardwareType: 'SIMULATOR',
      supportsDoorSensor: true,
      supportsGps: true,
      isSimulatedDevice: true,
      status: 'online',
      lastSeenAt: new Date(),
      ownerId: admin._id
    }),
    IoTDevice.create({
      deviceId: 'ESP32-SIM-FISH-01',
      name: 'Demo Simulator Node — Fish Reefer',
      apiKeyHash: hashDeviceKey(demoDeviceKey),
      hardwareType: 'SIMULATOR',
      supportsDoorSensor: true,
      supportsGps: true,
      isSimulatedDevice: true,
      status: 'online',
      lastSeenAt: new Date(),
      ownerId: admin._id
    })
  ]);

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000);
  const hoursAhead = (h) => new Date(now + h * 3600 * 1000);

  // Scenario 1: Tomato Shipment (IoT Simulated with excursion + recovery)
  const tomatoShipment = await Shipment.create({
    shipmentCode: 'CS-1001',
    commodityProfileId: tomatoProfile._id,
    commodityName: tomatoProfile.name,
    variety: tomatoProfile.variety,
    quantity: 1200,
    unit: 'kg',
    origin: { name: 'Salinas Valley Farm, CA', lat: 36.6777, lng: -121.6555 },
    destination: { name: 'San Francisco Wholesale Hub, CA', lat: 37.749, lng: -122.401 },
    dispatchAt: hoursAgo(8),
    expectedArrivalAt: hoursAhead(3),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: tomatoDevice._id,
    storageConfig: { targetTempC: 12, targetHumidityPct: 90, coolingUnitType: 'Refrigerated Truck' },
    baselinePricePerUnit: 2.4,
    status: 'in_transit',
    delayMinutes: 45,
    notes: 'Demonstration scenario: simulated IoT telemetry with loading-bay door-open disturbance.'
  });
  tomatoDevice.assignedShipmentId = tomatoShipment._id;
  await tomatoDevice.save();

  await appendShipmentEvent({
    shipmentId: tomatoShipment._id,
    eventType: 'SHIPMENT_CREATED',
    actorId: String(farmer._id),
    actorRole: farmer.role,
    provenance: 'VERIFIED_SYSTEM',
    eventData: { shipmentCode: tomatoShipment.shipmentCode, commodity: 'Tomato', mode: 'iot' },
    timestamp: hoursAgo(8)
  });

  const tomatoReadings = [
    { h: 7.5, t: 11.8, rh: 90, door: false, lat: 36.75, lng: -121.72 },
    { h: 6.0, t: 12.1, rh: 89, door: false, lat: 36.92, lng: -121.85 },
    { h: 4.5, t: 18.6, rh: 78, door: true, lat: 37.1, lng: -121.98 },
    { h: 3.5, t: 19.2, rh: 77, door: false, lat: 37.22, lng: -122.05 },
    { h: 2.0, t: 14.4, rh: 84, door: false, lat: 37.38, lng: -122.15 },
    { h: 0.5, t: 12.6, rh: 88, door: false, lat: 37.54, lng: -122.28 }
  ];

  for (const pt of tomatoReadings) {
    const r = await SensorReading.create({
      shipmentId: tomatoShipment._id,
      deviceId: tomatoDevice._id,
      temperatureC: pt.t,
      humidityPct: pt.rh,
      doorOpen: pt.door,
      batteryPct: 92,
      recordedAt: hoursAgo(pt.h),
      dataSource: 'IOT_SIMULATED'
    });
    await ShipmentLocation.create({
      shipmentId: tomatoShipment._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 56,
      locationSource: 'GPS_SIMULATED',
      recordedAt: hoursAgo(pt.h)
    });
    await evaluateReadingAndAlert({ shipment: tomatoShipment, profile: tomatoProfile, reading: r });
  }
  await runShipmentPrediction(tomatoShipment, admin);

  // Scenario 2: Fresh Fish Shipment (IoT Simulated with prolonged critical excursion)
  const fishShipment = await Shipment.create({
    shipmentCode: 'CS-1002',
    commodityProfileId: fishProfile._id,
    commodityName: fishProfile.name,
    variety: fishProfile.variety,
    quantity: 450,
    unit: 'kg',
    origin: { name: 'Monterey Pier Cold Dock, CA', lat: 36.6002, lng: -121.8947 },
    destination: { name: 'Oakland Seafood Terminal, CA', lat: 37.7955, lng: -122.2792 },
    dispatchAt: hoursAgo(6),
    expectedArrivalAt: hoursAhead(1.5),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: fishDevice._id,
    storageConfig: { targetTempC: 1, targetHumidityPct: null, coolingUnitType: 'Chilled Reefer Van' },
    baselinePricePerUnit: 11.5,
    status: 'delayed',
    delayMinutes: 110,
    notes: 'Demonstration scenario: Fresh Fish chilled shipment experiencing prolonged cooling excursion.'
  });
  fishDevice.assignedShipmentId = fishShipment._id;
  await fishDevice.save();

  await appendShipmentEvent({
    shipmentId: fishShipment._id,
    eventType: 'SHIPMENT_CREATED',
    actorId: String(farmer._id),
    actorRole: farmer.role,
    provenance: 'VERIFIED_SYSTEM',
    eventData: { shipmentCode: fishShipment.shipmentCode, commodity: 'Fresh Fish', mode: 'iot' },
    timestamp: hoursAgo(6)
  });

  const fishReadings = [
    { h: 5.5, t: 1.4, door: false, lat: 36.7, lng: -121.9 },
    { h: 4.0, t: 5.2, door: true, lat: 36.95, lng: -121.96 },
    { h: 2.5, t: 8.6, door: false, lat: 37.25, lng: -122.02 },
    { h: 1.5, t: 9.1, door: false, lat: 37.45, lng: -122.12 },
    { h: 0.4, t: 7.4, door: false, lat: 37.62, lng: -122.2 }
  ];

  for (const pt of fishReadings) {
    const r = await SensorReading.create({
      shipmentId: fishShipment._id,
      deviceId: fishDevice._id,
      temperatureC: pt.t,
      humidityPct: null,
      doorOpen: pt.door,
      batteryPct: 86,
      recordedAt: hoursAgo(pt.h),
      dataSource: 'IOT_SIMULATED'
    });
    await ShipmentLocation.create({
      shipmentId: fishShipment._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 42,
      locationSource: 'GPS_SIMULATED',
      delayMinutes: 110,
      recordedAt: hoursAgo(pt.h)
    });
    await evaluateReadingAndAlert({ shipment: fishShipment, profile: fishProfile, reading: r });
  }
  await runShipmentPrediction(fishShipment, admin);

  // Scenario 3: Chilled Pasteurized Milk Shipment (Sensorless Mode)
  const milkShipment = await Shipment.create({
    shipmentCode: 'CS-1003',
    commodityProfileId: milkProfile._id,
    commodityName: milkProfile.name,
    variety: milkProfile.variety,
    quantity: 900,
    unit: 'L',
    origin: { name: 'Modesto Dairy Co-op, CA', lat: 37.6391, lng: -120.9969 },
    destination: { name: 'Sacramento Regional Distribution, CA', lat: 38.5816, lng: -121.4944 },
    dispatchAt: hoursAgo(4),
    expectedArrivalAt: hoursAhead(2.5),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'sensorless',
    storageConfig: { targetTempC: 3, targetHumidityPct: null, coolingUnitType: 'Insulated Dairy Tanker' },
    baselinePricePerUnit: 1.6,
    status: 'in_transit',
    delayMinutes: 90,
    notes: 'Demonstration scenario: Sensorless mode relying on external weather & route delay estimates.'
  });

  await appendShipmentEvent({
    shipmentId: milkShipment._id,
    eventType: 'SHIPMENT_CREATED',
    actorId: String(farmer._id),
    actorRole: farmer.role,
    provenance: 'VERIFIED_SYSTEM',
    eventData: { shipmentCode: milkShipment.shipmentCode, commodity: 'Chilled Pasteurized Milk', mode: 'sensorless' },
    timestamp: hoursAgo(4)
  });

  await ShipmentLocation.create({
    shipmentId: milkShipment._id,
    lat: 38.12,
    lng: -121.29,
    speedKmh: 48,
    locationSource: 'ROUTE_INTERPOLATED',
    delayMinutes: 90,
    recordedAt: hoursAgo(0.5)
  });

  await EnvironmentalReading.create([
    {
      shipmentId: milkShipment._id,
      location: { lat: 37.85, lng: -121.15 },
      ambientTempC: 29.5,
      ambientHumidityPct: 48,
      weatherCondition: 'Warm Valley Afternoon (Fallback Estimate)',
      trafficDelayMinutes: 45,
      estimatedCargoExposureTempC: 7.4,
      dataSource: 'SIMULATED_FALLBACK',
      providerName: 'COLD-SIGHT-FALLBACK',
      recordedAt: hoursAgo(2.5)
    },
    {
      shipmentId: milkShipment._id,
      location: { lat: 38.12, lng: -121.29 },
      ambientTempC: 31.8,
      ambientHumidityPct: 44,
      weatherCondition: 'High Ambient Heat + Highway Delay (Fallback Estimate)',
      trafficDelayMinutes: 90,
      estimatedCargoExposureTempC: 8.9,
      dataSource: 'SIMULATED_FALLBACK',
      providerName: 'COLD-SIGHT-FALLBACK',
      recordedAt: hoursAgo(0.5)
    }
  ]);

  await runShipmentPrediction(milkShipment, admin);

  // Marketplace Facilities & Sample Request
  const [f1] = await ColdStorageFacility.create([
    {
      operatorId: operator._id,
      name: 'BayFront Precision Cold Hub',
      location: { address: '420 Maritime Way', city: 'Oakland', lat: 37.7955, lng: -122.2792 },
      supportedCommodities: ['Fresh Fish', 'Chilled Pasteurized Milk', 'Leafy Vegetables'],
      storageType: 'chilled',
      temperatureRange: { min: 0, max: 4 },
      totalCapacityMt: 80,
      availableCapacityMt: 52,
      rentalPricePerMtDay: 18.5,
      isAvailable: true,
      contactInfo: { phone: '+1-555-0180', email: 'bayfront@coldsight.demo' }
    },
    {
      operatorId: operator._id,
      name: 'Central Valley Agro-Chill Depot',
      location: { address: '880 Harvest Blvd', city: 'San Jose', lat: 37.3382, lng: -121.8863 },
      supportedCommodities: ['Tomato', 'Banana', 'Mango', 'Leafy Vegetables'],
      storageType: 'controlled_atmosphere',
      temperatureRange: { min: 8, max: 14 },
      totalCapacityMt: 120,
      availableCapacityMt: 74,
      rentalPricePerMtDay: 12.0,
      isAvailable: true,
      contactInfo: { phone: '+1-555-0185', email: 'valleychill@coldsight.demo' }
    }
  ]);

  await StorageRequest.create({
    facilityId: f1._id,
    farmerId: farmer._id,
    shipmentId: fishShipment._id,
    commodityName: 'Fresh Fish',
    requestedCapacityMt: 1.5,
    startDate: new Date(),
    durationDays: 3,
    notes: 'Priority emergency chill transfer requested due to transit cooling excursion.',
    status: 'pending'
  });

  return { seeded: true, shipments: 3, demoDeviceKey };
}

module.exports = {
  seedDemoData
};
