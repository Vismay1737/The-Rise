const { CommodityProfile } = require('../models/CommodityProfile');
const { IoTDevice } = require('../models/IoTDevice');
const { Shipment } = require('../models/Shipment');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { StorageRequest } = require('../models/StorageRequest');
const { Prediction } = require('../models/Prediction');
const { Recommendation } = require('../models/Recommendation');
const { hashDeviceKey } = require('../middleware/auth');
const { seedTimelineForShipment, createDemoAlert } = require('./demoAlerts');

async function seedDemoShipments({ users, facilities }) {
  const { farmer, transporter, admin } = users;
  const profiles = await CommodityProfile.find().lean();
  const findProfile = (name) => profiles.find((p) => p.name.toLowerCase().includes(name.toLowerCase()));

  const tomatoP = findProfile('Tomato');
  const fishP = findProfile('Fresh Fish');
  const mangoP = findProfile('Mango');
  const bananaP = findProfile('Banana');
  const leafyP = findProfile('Leafy Vegetables');
  const milkP = findProfile('Milk');

  const demoDeviceKey = 'demo-sim-device-key-2026';
  const keyHash = hashDeviceKey(demoDeviceKey);

  const deviceDefs = [
    { deviceId: 'ESP32-DEMO-001', name: 'Sim Node CS-1001 (SHT31+GPS)', hardwareType: 'SIMULATOR' },
    { deviceId: 'ESP32-DEMO-002', name: 'Sim Node CS-1002 (DS18B20+Reed)', hardwareType: 'SIMULATOR' },
    { deviceId: 'ESP32-DEMO-003', name: 'Sim Node CS-1003 (SHT31+GPS)', hardwareType: 'SIMULATOR' },
    { deviceId: 'ESP32-DEMO-005', name: 'Sim Node CS-1005 (SHT31+GPS)', hardwareType: 'SIMULATOR' },
    { deviceId: 'ESP32-DEMO-006', name: 'Sim Node CS-1006 (DS18B20+GPS)', hardwareType: 'SIMULATOR' }
  ];

  const devices = {};
  for (const def of deviceDefs) {
    devices[def.deviceId] = await IoTDevice.create({
      ...def,
      apiKeyHash: keyHash,
      supportsDoorSensor: true,
      supportsGps: true,
      isSimulatedDevice: true,
      isDemoData: true,
      status: 'online',
      lastSeenAt: new Date(),
      ownerId: admin._id
    });
  }

  const now = Date.now();
  const minsAgo = (m) => new Date(now - m * 60000);
  const hrsAhead = (h) => new Date(now + h * 3600000);

  // SCENARIO 1: NORMAL SHIPMENT (CS-1001, Tomatoes, 500 kg, 8C, 85%, LOW, IN TRANSIT)
  const cs1001 = await Shipment.create({
    shipmentCode: 'CS-1001',
    commodityProfileId: tomatoP._id,
    commodityName: 'Tomato',
    variety: tomatoP.variety,
    quantity: 500,
    unit: 'kg',
    origin: { name: 'Kundapura Agro Farm, Udupi (Demo)', lat: 13.6316, lng: 74.69 },
    destination: { name: 'Mangaluru Central Yard (Demo)', lat: 12.9141, lng: 74.856 },
    dispatchAt: minsAgo(90),
    expectedArrivalAt: hrsAhead(1.5),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: devices['ESP32-DEMO-001']._id,
    storageConfig: { targetTempC: 8, targetHumidityPct: 85, coolingUnitType: 'Refrigerated Truck' },
    baselinePricePerUnit: 25,
    currency: 'INR',
    status: 'in_transit',
    delayMinutes: 0,
    currentRiskLevel: 'LOW',
    latestRemainingShelfLifeHours: 218,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_1_NORMAL',
    notes: 'DEMO DATA: Normal chilled tomato shipment operating stably within target envelope.'
  });
  devices['ESP32-DEMO-001'].assignedShipmentId = cs1001._id;
  await devices['ESP32-DEMO-001'].save();

  for (const [idx, pt] of [
    { m: 80, t: 8.2, rh: 85, lat: 13.56, lng: 74.71 },
    { m: 60, t: 8.0, rh: 85, lat: 13.45, lng: 74.72 },
    { m: 40, t: 7.9, rh: 86, lat: 13.34, lng: 74.74 },
    { m: 20, t: 8.1, rh: 85, lat: 13.21, lng: 74.76 },
    { m: 5, t: 8.0, rh: 85, lat: 13.11, lng: 74.78 }
  ].entries()) {
    await SensorReading.create({
      shipmentId: cs1001._id,
      deviceId: devices['ESP32-DEMO-001']._id,
      temperatureC: pt.t,
      humidityPct: pt.rh,
      doorOpen: false,
      batteryPct: 97 - idx,
      recordedAt: minsAgo(pt.m),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_SHT31',
      isDemoData: true
    });
    await ShipmentLocation.create({
      shipmentId: cs1001._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 46,
      locationSource: 'GPS_SIMULATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  await Prediction.create({
    shipmentId: cs1001._id,
    commodityName: 'Tomato',
    modelType: 'Physics-based (Q10 + Arrhenius · DEMO)',
    dataSource: 'IOT_SIMULATED',
    isDemoData: true,
    initialShelfLifeHours: 240,
    remainingShelfLifeHours: 218,
    qualityDegradationPct: 9.2,
    spoilageRisk: 'LOW',
    confidence: 'HIGH',
    uncertaintyHours: { lower: 200, upper: 235 },
    mainFactors: ['Conditions within illustrative operating bounds'],
    recommendedAction: 'Continue monitoring under current refrigeration settings'
  });

  await seedTimelineForShipment({
    shipment: cs1001,
    actor: farmer,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(90), data: { scenario: 'Normal Shipment' } },
      { eventType: 'IOT_DEVICE_CONNECTED', timestamp: minsAgo(85), provenance: 'IOT_SIMULATED', data: { deviceId: 'ESP32-DEMO-001' } },
      { eventType: 'TEMPERATURE_STABLE', timestamp: minsAgo(20), provenance: 'IOT_SIMULATED', data: { tempC: 8.1 } }
    ]
  });

  // SCENARIO 2: TEMPERATURE EXCURSION (CS-1002, Fresh Fish, 300 kg, 12C, 90%, CRITICAL, DELAYED)
  const cs1002 = await Shipment.create({
    shipmentCode: 'CS-1002',
    commodityProfileId: fishP._id,
    commodityName: 'Fresh Fish',
    variety: fishP.variety,
    quantity: 300,
    unit: 'kg',
    origin: { name: 'Kundapura Harbor Dock (Demo)', lat: 13.6213, lng: 74.69 },
    destination: { name: 'Bengaluru Wholesale Terminal (Demo)', lat: 12.9716, lng: 77.5946 },
    dispatchAt: minsAgo(150),
    expectedArrivalAt: hrsAhead(5.5),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: devices['ESP32-DEMO-002']._id,
    storageConfig: { targetTempC: 1, targetHumidityPct: 90, coolingUnitType: 'Chilled Marine Reefer' },
    baselinePricePerUnit: 185,
    currency: 'INR',
    status: 'delayed',
    delayMinutes: 95,
    currentRiskLevel: 'CRITICAL',
    latestRemainingShelfLifeHours: 3.2,
    rescueEligible: true,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_2_EXCURSION',
    notes: 'DEMO DATA: Prolonged thermal excursion on Fresh Fish; quality estimate only — do NOT assume safe for consumption.'
  });
  devices['ESP32-DEMO-002'].assignedShipmentId = cs1002._id;
  await devices['ESP32-DEMO-002'].save();

  for (const pt of [
    { m: 140, t: 1.6, rh: 91, door: false, lat: 13.52, lng: 74.71 },
    { m: 110, t: 5.4, rh: 89, door: true, lat: 13.34, lng: 74.74 },
    { m: 80, t: 9.8, rh: 89, door: false, lat: 13.18, lng: 74.78 },
    { m: 45, t: 11.7, rh: 90, door: false, lat: 13.02, lng: 74.82 },
    { m: 10, t: 12.0, rh: 90, door: false, lat: 12.9141, lng: 74.856 }
  ]) {
    await SensorReading.create({
      shipmentId: cs1002._id,
      deviceId: devices['ESP32-DEMO-002']._id,
      temperatureC: pt.t,
      secondaryTempC: Number((pt.t + 0.3).toFixed(1)),
      humidityPct: pt.rh,
      doorOpen: pt.door,
      batteryPct: 84,
      recordedAt: minsAgo(pt.m),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_DS18B20',
      isDemoData: true
    });
    await ShipmentLocation.create({
      shipmentId: cs1002._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 36,
      delayMinutes: 95,
      locationSource: 'GPS_SIMULATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  await Prediction.create({
    shipmentId: cs1002._id,
    commodityName: 'Fresh Fish',
    modelType: 'Physics-based (Q10 + Arrhenius · DEMO)',
    dataSource: 'IOT_SIMULATED',
    isDemoData: true,
    initialShelfLifeHours: 72,
    remainingShelfLifeHours: 3.2,
    qualityDegradationPct: 95.5,
    spoilageRisk: 'CRITICAL',
    confidence: 'HIGH',
    uncertaintyHours: { lower: 1.8, upper: 4.6 },
    mainFactors: ['Prolonged critical excursion (12.0°C)', 'Door opened during transit', '95m delay'],
    recommendedAction: 'Inspect immediately; evaluate nearby Freshness Rescue buyers or cold storage. Quality estimate does NOT certify food safety.'
  });

  await createDemoAlert({
    shipment: cs1002,
    type: 'TEMP_EXCURSION',
    severity: 'CRITICAL',
    title: 'Critical Excursion 12.0°C on Fresh Fish (CS-1002)',
    message: 'Simulated sensor reading 12.0°C exceeded 8.0°C critical threshold. Freshness Rescue activated; do not certify food safety without physical inspection.',
    triggerValue: 12.0,
    thresholdValue: 8.0,
    dataSource: 'IOT_SIMULATED',
    createdAt: minsAgo(10)
  });

  await seedTimelineForShipment({
    shipment: cs1002,
    actor: transporter,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(150), data: { commodity: 'Fresh Fish', qtyKg: 300 } },
      { eventType: 'DOOR_OPENED', timestamp: minsAgo(110), provenance: 'IOT_SIMULATED', data: { doorOpen: true } },
      { eventType: 'TEMPERATURE_EXCURSION_DETECTED', timestamp: minsAgo(80), provenance: 'IOT_SIMULATED', data: { tempC: 9.8 } },
      { eventType: 'AI_RISK_CRITICAL', timestamp: minsAgo(10), provenance: 'AI_GENERATED', data: { remainingHours: 3.2, tempC: 12.0 } },
      { eventType: 'FRESHNESS_RESCUE_ACTIVATED', timestamp: minsAgo(8), data: { eligible: true } }
    ]
  });

  // SCENARIO 3: FRESHNESS RESCUE (CS-1003, Mangoes, 750 kg, 15C, 82%, HIGH, RESCUE RECOMMENDED, ETA 4h vs life 2h)
  const cs1003 = await Shipment.create({
    shipmentCode: 'CS-1003',
    commodityProfileId: mangoP._id,
    commodityName: 'Mango',
    variety: mangoP.variety,
    quantity: 750,
    unit: 'kg',
    origin: { name: 'Udupi Orchard Co-op (Demo)', lat: 13.3409, lng: 74.7421 },
    destination: { name: 'Mysuru Central Market (Demo — 4h ETA)', lat: 12.2958, lng: 76.6394 },
    dispatchAt: minsAgo(120),
    expectedArrivalAt: hrsAhead(4.0),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: devices['ESP32-DEMO-003']._id,
    storageConfig: { targetTempC: 12, targetHumidityPct: 85, coolingUnitType: 'Refrigerated Truck' },
    baselinePricePerUnit: 58,
    currency: 'INR',
    status: 'rescue_recommended',
    delayMinutes: 40,
    currentRiskLevel: 'HIGH',
    latestRemainingShelfLifeHours: 2.0,
    rescueEligible: true,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_3_RESCUE',
    notes: 'DEMO DATA: Original ETA 4h exceeds 2h remaining quality shelf life; 3 nearby coastal buyers discovered.'
  });
  devices['ESP32-DEMO-003'].assignedShipmentId = cs1003._id;
  await devices['ESP32-DEMO-003'].save();

  for (const pt of [
    { m: 100, t: 12.2, rh: 86, lat: 13.25, lng: 74.77 },
    { m: 70, t: 13.6, rh: 84, lat: 13.12, lng: 74.81 },
    { m: 40, t: 14.5, rh: 83, lat: 12.99, lng: 74.84 },
    { m: 12, t: 15.0, rh: 82, lat: 12.92, lng: 74.87 }
  ]) {
    await SensorReading.create({
      shipmentId: cs1003._id,
      deviceId: devices['ESP32-DEMO-003']._id,
      temperatureC: pt.t,
      humidityPct: pt.rh,
      doorOpen: false,
      batteryPct: 89,
      recordedAt: minsAgo(pt.m),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_SHT31',
      isDemoData: true
    });
    await ShipmentLocation.create({
      shipmentId: cs1003._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 48,
      locationSource: 'GPS_SIMULATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  await Prediction.create({
    shipmentId: cs1003._id,
    commodityName: 'Mango',
    modelType: 'Physics-based (Q10 + Arrhenius · DEMO)',
    dataSource: 'IOT_SIMULATED',
    isDemoData: true,
    initialShelfLifeHours: 288,
    remainingShelfLifeHours: 2.0,
    qualityDegradationPct: 99.3,
    spoilageRisk: 'HIGH',
    confidence: 'MEDIUM',
    uncertaintyHours: { lower: 1.5, upper: 2.6 },
    mainFactors: ['15.0°C exposure exceeds 13°C optimal max', 'Original ETA (4h) > remaining quality window (2h)'],
    recommendedAction: 'Activate Freshness Rescue: divert to nearby Mangaluru/Bantwal buyer within 1 hour.'
  });

  await createDemoAlert({
    shipment: cs1003,
    type: 'HIGH_SPOILAGE_RISK',
    severity: 'HIGH',
    title: 'Freshness Rescue Recommended for Mangoes (CS-1003)',
    message: 'Original ETA (4.0h) exceeds remaining estimated quality window (2.0h) at 15.0°C. Three nearby demo buyers discovered.',
    triggerValue: 2.0,
    thresholdValue: 4.0,
    dataSource: 'AI_GENERATED',
    createdAt: minsAgo(12)
  });

  await seedTimelineForShipment({
    shipment: cs1003,
    actor: farmer,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(120), data: { commodity: 'Mango', qtyKg: 750 } },
      { eventType: 'TEMP_DRIFT_WARNING', timestamp: minsAgo(40), provenance: 'IOT_SIMULATED', data: { tempC: 14.5 } },
      { eventType: 'AI_RISK_HIGH', timestamp: minsAgo(14), provenance: 'AI_GENERATED', data: { remainingHours: 2.0, etaHours: 4.0 } },
      { eventType: 'RESCUE_BUYERS_DISCOVERED', timestamp: minsAgo(10), data: { candidateCount: 3 } }
    ]
  });

  // SCENARIO 4: SENSORLESS MONITORING (CS-1004, Bananas, 1000 kg, SENSORLESS)
  const cs1004 = await Shipment.create({
    shipmentCode: 'CS-1004',
    commodityProfileId: bananaP._id,
    commodityName: 'Banana',
    variety: bananaP.variety,
    quantity: 1000,
    unit: 'kg',
    origin: { name: 'Kundapura Farm Hub (Demo)', lat: 13.6213, lng: 74.69 },
    destination: { name: 'Mangaluru Port Market (Demo)', lat: 12.9141, lng: 74.856 },
    dispatchAt: minsAgo(180),
    expectedArrivalAt: hrsAhead(2.0),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'sensorless',
    storageConfig: { targetTempC: 13.5, targetHumidityPct: 90, coolingUnitType: 'Insulated Non-IoT Van' },
    baselinePricePerUnit: 36,
    currency: 'INR',
    status: 'in_transit',
    delayMinutes: 55,
    currentRiskLevel: 'MODERATE',
    latestRemainingShelfLifeHours: 42.0,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_4_SENSORLESS',
    notes: 'DEMO DATA: Sensorless mode. External weather exposure is an estimate, NOT internal cargo temperature.'
  });

  for (const pt of [
    { m: 150, amb: 30.8, est: 16.4, lat: 13.48, lng: 74.71 },
    { m: 90, amb: 32.5, est: 17.8, lat: 13.28, lng: 74.76 },
    { m: 25, amb: 33.9, est: 19.1, lat: 13.08, lng: 74.81 }
  ]) {
    await EnvironmentalReading.create({
      shipmentId: cs1004._id,
      location: { lat: pt.lat, lng: pt.lng },
      ambientTempC: pt.amb,
      ambientHumidityPct: 74,
      weatherCondition: 'Coastal Afternoon Heat + NH-66 Delay (SIMULATED FALLBACK)',
      trafficDelayMinutes: 55,
      estimatedCargoExposureTempC: pt.est,
      dataSource: 'SIMULATED_FALLBACK',
      isDemoData: true,
      providerName: 'COLD-SIGHT-DEMO-WEATHER',
      recordedAt: minsAgo(pt.m)
    });
    await ShipmentLocation.create({
      shipmentId: cs1004._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 41,
      delayMinutes: 55,
      locationSource: 'ROUTE_INTERPOLATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  await Prediction.create({
    shipmentId: cs1004._id,
    commodityName: 'Banana',
    modelType: 'Physics-based Sensorless Estimate (DEMO)',
    dataSource: 'EXTERNAL_ESTIMATE',
    isDemoData: true,
    initialShelfLifeHours: 336,
    remainingShelfLifeHours: 42.0,
    qualityDegradationPct: 16.4,
    spoilageRisk: 'MODERATE',
    confidence: 'LOW',
    uncertaintyHours: { lower: 28.0, upper: 56.0 },
    mainFactors: ['External ambient 33.9°C (estimated cargo exposure ~19.1°C)', '55m traffic delay', 'No direct internal sensor'],
    recommendedAction: 'Perform handheld probe check at Manipal/Udupi checkpoint to narrow uncertainty.'
  });

  await seedTimelineForShipment({
    shipment: cs1004,
    actor: farmer,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(180), data: { mode: 'sensorless', commodity: 'Banana' } },
      { eventType: 'EXTERNAL_WEATHER_ESTIMATE', timestamp: minsAgo(25), provenance: 'EXTERNAL_ESTIMATE', data: { ambientC: 33.9, estCargoC: 19.1 } }
    ]
  });

  // SCENARIO 5: SUCCESSFUL RECOVERY (CS-1005, Leafy Vegetables, 250 kg, HIGH, RESCUED - DEMO)
  const cs1005 = await Shipment.create({
    shipmentCode: 'CS-1005',
    commodityProfileId: leafyP._id,
    commodityName: 'Leafy Vegetables',
    variety: leafyP.variety,
    quantity: 250,
    unit: 'kg',
    origin: { name: 'Bantwal Leafy Growers (Demo)', lat: 12.8919, lng: 75.0352 },
    destination: { name: 'Green Basket Wholesale (Demo — Redirected)', lat: 12.901, lng: 74.852 },
    dispatchAt: minsAgo(130),
    expectedArrivalAt: minsAgo(5),
    actualArrivalAt: minsAgo(10),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: devices['ESP32-DEMO-005']._id,
    storageConfig: { targetTempC: 1, targetHumidityPct: 96, coolingUnitType: 'Chilled Van' },
    baselinePricePerUnit: 24,
    currency: 'INR',
    status: 'rescued_demo',
    delayMinutes: 25,
    currentRiskLevel: 'HIGH',
    latestRemainingShelfLifeHours: 6.5,
    rescueEligible: false,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_5_RESCUED',
    notes: 'DEMO DATA / SIMULATED TRANSACTION: Farmer approved rescue buyer; shipment redirected and delivered.'
  });
  devices['ESP32-DEMO-005'].assignedShipmentId = cs1005._id;
  await devices['ESP32-DEMO-005'].save();

  for (const pt of [
    { m: 120, t: 1.8, rh: 95, lat: 12.892, lng: 75.01 },
    { m: 80, t: 6.4, rh: 88, lat: 12.895, lng: 74.94 },
    { m: 45, t: 5.1, rh: 90, lat: 12.899, lng: 74.89 },
    { m: 10, t: 3.4, rh: 92, lat: 12.901, lng: 74.852 }
  ]) {
    await SensorReading.create({
      shipmentId: cs1005._id,
      deviceId: devices['ESP32-DEMO-005']._id,
      temperatureC: pt.t,
      humidityPct: pt.rh,
      doorOpen: false,
      batteryPct: 91,
      recordedAt: minsAgo(pt.m),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_SHT31',
      isDemoData: true
    });
    await ShipmentLocation.create({
      shipmentId: cs1005._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 42,
      locationSource: 'GPS_SIMULATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  await seedTimelineForShipment({
    shipment: cs1005,
    actor: farmer,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(130), data: { commodity: 'Leafy Vegetables', qtyKg: 250 } },
      { eventType: 'TEMPERATURE_EXCURSION_DETECTED', timestamp: minsAgo(80), provenance: 'IOT_SIMULATED', data: { tempC: 6.4 } },
      { eventType: 'RESCUE_BUYERS_DISCOVERED', timestamp: minsAgo(55), data: { buyerCount: 3 } },
      { eventType: 'RESCUE_APPROVED_SIMULATED', timestamp: minsAgo(35), data: { buyer: 'Green Basket Wholesale (Demo)' } },
      { eventType: 'SHIPMENT_REDIRECTED_SIMULATED', timestamp: minsAgo(30), data: { newDestination: 'Mangaluru' } },
      { eventType: 'RESCUE_DELIVERY_CONFIRMED_SIMULATED', timestamp: minsAgo(10), data: { status: 'RESCUED - DEMO' } }
    ]
  });

  // SCENARIO 6: COLD STORAGE ALLOCATION (CS-1006, Chilled Pasteurized Milk, 1200 litres, MODERATE, STORAGE REQUESTED)
  const cs1006 = await Shipment.create({
    shipmentCode: 'CS-1006',
    commodityProfileId: milkP._id,
    commodityName: 'Chilled Pasteurized Milk',
    variety: milkP.variety,
    quantity: 1200,
    unit: 'litres',
    origin: { name: 'Manipal Dairy Co-op (Demo)', lat: 13.3525, lng: 74.7868 },
    destination: { name: 'Udupi-Manipal Dairy & Agro Chill Vault (Demo)', lat: 13.3442, lng: 74.7651 },
    dispatchAt: minsAgo(65),
    expectedArrivalAt: hrsAhead(1.0),
    farmerId: farmer._id,
    transporterId: transporter._id,
    monitoringMode: 'iot',
    deviceId: devices['ESP32-DEMO-006']._id,
    storageConfig: { targetTempC: 3, targetHumidityPct: 80, coolingUnitType: 'Insulated Milk Tanker' },
    baselinePricePerUnit: 48,
    currency: 'INR',
    status: 'storage_requested',
    delayMinutes: 20,
    currentRiskLevel: 'MODERATE',
    latestRemainingShelfLifeHours: 54.0,
    isDemoData: true,
    demoScenarioTag: 'SCENARIO_6_STORAGE',
    notes: 'DEMO DATA: Compatible cold-storage facility recommended and storage allocation requested.'
  });
  devices['ESP32-DEMO-006'].assignedShipmentId = cs1006._id;
  await devices['ESP32-DEMO-006'].save();

  for (const pt of [
    { m: 55, t: 3.4, lat: 13.351, lng: 74.781 },
    { m: 30, t: 5.2, lat: 13.348, lng: 74.773 },
    { m: 8, t: 5.8, lat: 13.345, lng: 74.768 }
  ]) {
    await SensorReading.create({
      shipmentId: cs1006._id,
      deviceId: devices['ESP32-DEMO-006']._id,
      temperatureC: pt.t,
      humidityPct: 80,
      doorOpen: false,
      batteryPct: 93,
      recordedAt: minsAgo(pt.m),
      dataSource: 'IOT_SIMULATED',
      sensorType: 'ESP32_DS18B20',
      isDemoData: true
    });
    await ShipmentLocation.create({
      shipmentId: cs1006._id,
      lat: pt.lat,
      lng: pt.lng,
      speedKmh: 38,
      locationSource: 'GPS_SIMULATED',
      isDemoData: true,
      recordedAt: minsAgo(pt.m)
    });
  }

  const compatibleFacility =
    facilities.find((f) => f.supportedCommodities.includes('Chilled Pasteurized Milk') && f.availableCapacityMt >= 2) ||
    facilities[0];

  await StorageRequest.create({
    facilityId: compatibleFacility._id,
    farmerId: farmer._id,
    shipmentId: cs1006._id,
    commodityName: 'Chilled Pasteurized Milk',
    requestedCapacityMt: 1.5,
    startDate: new Date(),
    durationDays: 2,
    notes: 'DEMO DATA: Auto-matched compatible cold storage (1-5C, 34 MT available).',
    status: 'pending',
    isDemoData: true
  });

  await createDemoAlert({
    shipment: cs1006,
    type: 'TEMP_EXCURSION',
    severity: 'WARNING',
    title: 'Moderate Temp Drift (5.8°C) — Cold Storage Requested (CS-1006)',
    message: 'Milk tanker drifting above 4°C target; compatible Udupi cold-storage vault recommended.',
    triggerValue: 5.8,
    thresholdValue: 4.0,
    dataSource: 'IOT_SIMULATED',
    createdAt: minsAgo(8)
  });

  await seedTimelineForShipment({
    shipment: cs1006,
    actor: farmer,
    events: [
      { eventType: 'SHIPMENT_CREATED', timestamp: minsAgo(65), data: { commodity: 'Chilled Pasteurized Milk', qtyLitres: 1200 } },
      { eventType: 'TEMP_DRIFT_WARNING', timestamp: minsAgo(30), provenance: 'IOT_SIMULATED', data: { tempC: 5.2 } },
      { eventType: 'COLD_STORAGE_REQUESTED', timestamp: minsAgo(6), data: { facility: compatibleFacility.name } }
    ]
  });

  return {
    shipmentsByCode: {
      'CS-1001': cs1001,
      'CS-1002': cs1002,
      'CS-1003': cs1003,
      'CS-1004': cs1004,
      'CS-1005': cs1005,
      'CS-1006': cs1006
    },
    demoDeviceKey
  };
}

module.exports = { seedDemoShipments };
