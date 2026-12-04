/**
 * Separated Illustrative Demonstration Data for Standalone UI Preview.
 * Replaced automatically when connected to a live authenticated backend session.
 */

const now = Date.now();
const minsAgo = (m) => new Date(now - m * 60000).toISOString();
const hrsAgo = (h) => new Date(now - h * 3600000).toISOString();

export const DEMO_USER = {
  id: 'demo-user-01',
  name: 'Alex Rivera',
  email: 'ops@coldsight.demo',
  role: 'admin',
  organization: 'COLD SIGHT Operations (Demo)',
  phone: '+1-555-0192'
};

export const DEMO_COMMODITIES = [
  { _id: 'com-tomato', name: 'Tomato', category: 'fruit', variety: 'Roma Vine-Ripened', recommendedTempRange: { min: 10, max: 13 }, recommendedHumidityRange: { applicable: true, min: 85, max: 95 }, baselineShelfLifeHours: 96, referenceTempC: 12, q10Factor: 2.1, excursionThresholds: { warningTempC: 15, criticalTempC: 20 } },
  { _id: 'com-fish', name: 'Fresh Fish', category: 'fish', variety: 'Chilled Atlantic Fillet', recommendedTempRange: { min: 0, max: 2 }, recommendedHumidityRange: { applicable: false, min: 85, max: 98 }, baselineShelfLifeHours: 72, referenceTempC: 1, q10Factor: 3.0, excursionThresholds: { warningTempC: 4, criticalTempC: 8 } },
  { _id: 'com-milk', name: 'Pasteurized Milk', category: 'dairy', variety: 'Whole Chilled Dairy', recommendedTempRange: { min: 1, max: 4 }, recommendedHumidityRange: { applicable: false, min: 70, max: 90 }, baselineShelfLifeHours: 144, referenceTempC: 3, q10Factor: 2.8, excursionThresholds: { warningTempC: 6, criticalTempC: 10 } },
  { _id: 'com-leafy', name: 'Leafy Vegetables', category: 'vegetable', variety: 'Baby Spinach', recommendedTempRange: { min: 0, max: 2 }, recommendedHumidityRange: { applicable: true, min: 95, max: 98 }, baselineShelfLifeHours: 120, referenceTempC: 1, q10Factor: 2.6, excursionThresholds: { warningTempC: 5, criticalTempC: 10 } },
  { _id: 'com-mango', name: 'Mango', category: 'fruit', variety: 'Alphonso', recommendedTempRange: { min: 10, max: 13 }, recommendedHumidityRange: { applicable: true, min: 85, max: 90 }, baselineShelfLifeHours: 168, referenceTempC: 12, q10Factor: 2.2, excursionThresholds: { warningTempC: 15, criticalTempC: 21 } }
];

export const DEMO_SHIPMENTS = [
  {
    _id: 'ship-1024',
    shipmentCode: 'CS-1024',
    commodityName: 'Tomato',
    variety: 'Roma Vine-Ripened',
    quantity: 1200,
    unit: 'kg',
    origin: { name: 'Kundapura Farm Belt, KA', lat: 13.6316, lng: 74.69 },
    destination: { name: 'Mangaluru Central Yard, KA', lat: 12.9141, lng: 74.856 },
    currentLocation: { lat: 13.3409, lng: 74.7421, label: 'Udupi NH-66 Corridor' },
    transporterName: 'FrostLine Fleet #14',
    monitoringMode: 'iot',
    dataSource: 'IOT_SIMULATED',
    status: 'in_transit',
    currentRiskLevel: 'LOW',
    latestRemainingShelfLifeHours: 68,
    baselineShelfLifeHours: 96,
    currentTempC: 11.8,
    currentHumidityPct: 89,
    targetTempRange: { min: 10, max: 13 },
    delayMinutes: 0,
    expectedArrivalAt: new Date(now + 3 * 3600000).toISOString(),
    updatedAt: minsAgo(4)
  },
  {
    _id: 'ship-1025',
    shipmentCode: 'CS-1025',
    commodityName: 'Fresh Fish',
    variety: 'Chilled Atlantic Fillet',
    quantity: 450,
    unit: 'kg',
    origin: { name: 'Malpe Harbor Dock, Udupi', lat: 13.3474, lng: 74.7007 },
    destination: { name: 'Bengaluru Wholesale Terminal, KA', lat: 12.9716, lng: 77.5946 },
    currentLocation: { lat: 12.999, lng: 75.792, label: 'Hassan Shiradi Ghat NH-75' },
    transporterName: 'Karavali Reefer #07',
    monitoringMode: 'iot',
    dataSource: 'IOT_SIMULATED',
    status: 'delayed',
    currentRiskLevel: 'HIGH',
    latestRemainingShelfLifeHours: 12,
    baselineShelfLifeHours: 72,
    currentTempC: 7.4,
    currentHumidityPct: 84,
    targetTempRange: { min: 0, max: 2 },
    delayMinutes: 95,
    expectedArrivalAt: new Date(now + 1.5 * 3600000).toISOString(),
    updatedAt: minsAgo(2)
  },
  {
    _id: 'ship-1026',
    shipmentCode: 'CS-1026',
    commodityName: 'Pasteurized Milk',
    variety: 'Whole Chilled Dairy',
    quantity: 800,
    unit: 'litres',
    origin: { name: 'Manipal Dairy Co-op, Udupi', lat: 13.3525, lng: 74.7928 },
    destination: { name: 'Mysuru Cold Distribution Hub, KA', lat: 12.2958, lng: 76.6394 },
    currentLocation: { lat: 12.4244, lng: 75.7382, label: 'Madikeri Bypass Corridor' },
    transporterName: 'Valley Tanker #03',
    monitoringMode: 'sensorless',
    dataSource: 'EXTERNAL_ESTIMATE',
    status: 'in_transit',
    currentRiskLevel: 'MODERATE',
    latestRemainingShelfLifeHours: 36,
    baselineShelfLifeHours: 144,
    currentTempC: 5.9,
    currentHumidityPct: 52,
    targetTempRange: { min: 1, max: 4 },
    delayMinutes: 45,
    expectedArrivalAt: new Date(now + 2.2 * 3600000).toISOString(),
    updatedAt: minsAgo(9)
  },
  {
    _id: 'ship-1027',
    shipmentCode: 'CS-1027',
    commodityName: 'Leafy Vegetables',
    variety: 'Baby Spinach',
    quantity: 620,
    unit: 'kg',
    origin: { name: 'Puttur Agro Growers, KA', lat: 12.7596, lng: 75.2027 },
    destination: { name: 'Mangaluru Port Cold Terminal, KA', lat: 12.9279, lng: 74.8235 },
    currentLocation: { lat: 12.8906, lng: 75.0352, label: 'Bantwal NH-75 Staging' },
    transporterName: 'FrostLine Fleet #09',
    monitoringMode: 'iot',
    dataSource: 'IOT_MEASURED',
    status: 'in_transit',
    currentRiskLevel: 'LOW',
    latestRemainingShelfLifeHours: 94,
    baselineShelfLifeHours: 120,
    currentTempC: 1.4,
    currentHumidityPct: 96,
    targetTempRange: { min: 0, max: 2 },
    delayMinutes: 0,
    expectedArrivalAt: new Date(now + 1.1 * 3600000).toISOString(),
    updatedAt: minsAgo(3)
  }
];

export const DEMO_READINGS_BY_CODE = {
  'CS-1024': [
    { recordedAt: hrsAgo(6), temperatureC: 11.4, humidityPct: 90, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(5), temperatureC: 11.9, humidityPct: 89, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(4), temperatureC: 12.6, humidityPct: 87, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(3), temperatureC: 12.1, humidityPct: 88, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(2), temperatureC: 11.7, humidityPct: 90, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(1), temperatureC: 11.8, humidityPct: 89, doorOpen: false, dataSource: 'IOT_SIMULATED' }
  ],
  'CS-1025': [
    { recordedAt: hrsAgo(6), temperatureC: 1.5, humidityPct: 90, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(5), temperatureC: 3.8, humidityPct: 88, doorOpen: true, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(4), temperatureC: 6.9, humidityPct: 84, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(3), temperatureC: 8.6, humidityPct: 81, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(2), temperatureC: 8.1, humidityPct: 82, doorOpen: false, dataSource: 'IOT_SIMULATED' },
    { recordedAt: hrsAgo(1), temperatureC: 7.4, humidityPct: 84, doorOpen: false, dataSource: 'IOT_SIMULATED' }
  ],
  'CS-1026': [
    { recordedAt: hrsAgo(5), temperatureC: 4.1, humidityPct: 54, doorOpen: false, dataSource: 'EXTERNAL_ESTIMATE', ambientTempC: 28.5 },
    { recordedAt: hrsAgo(4), temperatureC: 4.9, humidityPct: 53, doorOpen: false, dataSource: 'EXTERNAL_ESTIMATE', ambientTempC: 30.1 },
    { recordedAt: hrsAgo(3), temperatureC: 5.4, humidityPct: 50, doorOpen: false, dataSource: 'EXTERNAL_ESTIMATE', ambientTempC: 31.4 },
    { recordedAt: hrsAgo(2), temperatureC: 5.8, humidityPct: 49, doorOpen: false, dataSource: 'EXTERNAL_ESTIMATE', ambientTempC: 32.0 },
    { recordedAt: hrsAgo(1), temperatureC: 5.9, humidityPct: 52, doorOpen: false, dataSource: 'EXTERNAL_ESTIMATE', ambientTempC: 31.6 }
  ],
  'CS-1027': [
    { recordedAt: hrsAgo(4), temperatureC: 1.1, humidityPct: 96, doorOpen: false, dataSource: 'IOT_MEASURED' },
    { recordedAt: hrsAgo(3), temperatureC: 1.3, humidityPct: 97, doorOpen: false, dataSource: 'IOT_MEASURED' },
    { recordedAt: hrsAgo(2), temperatureC: 1.5, humidityPct: 96, doorOpen: false, dataSource: 'IOT_MEASURED' },
    { recordedAt: hrsAgo(1), temperatureC: 1.4, humidityPct: 96, doorOpen: false, dataSource: 'IOT_MEASURED' }
  ]
};

export const DEMO_ALERTS = [
  {
    _id: 'alt-1',
    shipmentCode: 'CS-1025',
    commodityName: 'Fresh Fish',
    title: 'Critical Temperature Excursion (8.6°C Peak)',
    message: 'Chilled fish cargo exceeded 4.0°C warning and 8.0°C critical bounds for 140 minutes.',
    severity: 'CRITICAL',
    recommendedAction: 'Prioritize delivery, inspect compressor airflow, or divert to Karavali Marine Chill Hub (Mangaluru).',
    dataSource: 'IOT_SIMULATED',
    acknowledged: false,
    createdAt: minsAgo(18)
  },
  {
    _id: 'alt-2',
    shipmentCode: 'CS-1026',
    commodityName: 'Pasteurized Milk',
    title: 'Elevated Ambient Exposure & Highway Delay',
    message: 'Sensorless model estimates internal exposure ~5.9°C due to 32°C highway heat and 45m traffic delay.',
    severity: 'WARNING',
    recommendedAction: 'Perform handheld probe check at Mysuru staging bay.',
    dataSource: 'EXTERNAL_ESTIMATE',
    acknowledged: false,
    createdAt: minsAgo(34)
  },
  {
    _id: 'alt-3',
    shipmentCode: 'CS-1025',
    commodityName: 'Fresh Fish',
    title: 'Cargo Door Open Event Detected',
    message: 'Rear reefer door reed switch reported open state during coastal transfer.',
    severity: 'WARNING',
    recommendedAction: 'Verify door seal latch closure with driver.',
    dataSource: 'IOT_SIMULATED',
    acknowledged: false,
    createdAt: hrsAgo(5)
  },
  {
    _id: 'alt-4',
    shipmentCode: 'CS-1024',
    commodityName: 'Tomato',
    title: 'Telemetry Stream Connected',
    message: 'ESP32-SIM-TOMATO-01 established authenticated telemetry link.',
    severity: 'INFO',
    recommendedAction: 'Continue routine monitoring.',
    dataSource: 'IOT_SIMULATED',
    acknowledged: true,
    createdAt: hrsAgo(6)
  }
];

export const DEMO_ACTIVITY = [
  { type: 'AI prediction updated', detail: 'CS-1025 Fresh Fish dropped to 12h est. shelf life', time: minsAgo(2), tone: 'red' },
  { type: 'Temperature warning', detail: 'CS-1026 Pasteurized Milk ambient heat exposure + delay', time: minsAgo(34), tone: 'amber' },
  { type: 'Shipment delayed', detail: 'CS-1025 delayed +95 min on NH-75 Shiradi Ghat', time: hrsAgo(1.5), tone: 'amber' },
  { type: 'Sensor connected', detail: 'CS-1027 Leafy Vegetables live ESP32 DHT22 active', time: hrsAgo(4), tone: 'green' },
  { type: 'Shipment registered', detail: 'CS-1024 Tomato (1,200 kg) signed genesis event', time: hrsAgo(6), tone: 'teal' },
  { type: 'Shipment delivered', detail: 'CS-1021 Mango delivered with 94% freshness preserved', time: hrsAgo(11), tone: 'green' }
];

export const DEMO_FACILITIES = [
  {
    _id: 'fac-1',
    name: 'Karavali Marine Chill Hub',
    location: { city: 'Mangaluru', address: 'Panambur Port Rd, Berth 4, Mangaluru', lat: 12.9279, lng: 74.8235 },
    supportedCommodities: ['Fresh Fish', 'Pasteurized Milk', 'Leafy Vegetables'],
    storageType: 'Chilled Marine & Dairy',
    temperatureRange: { min: 0, max: 4 },
    totalCapacityMt: 80,
    availableCapacityMt: 52,
    rentalPricePerMtDay: 18.5,
    isAvailable: true,
    contactInfo: { phone: '+91-824-555-0180', email: 'mangaluru@coldsight.demo' }
  },
  {
    _id: 'fac-2',
    name: 'Udupi Coast Agro-Chill Depot',
    location: { city: 'Udupi', address: 'NH-66 Kadiyali Logistics Zone, Udupi', lat: 13.3409, lng: 74.7421 },
    supportedCommodities: ['Tomato', 'Mango', 'Banana', 'Leafy Vegetables'],
    storageType: 'Controlled Atmosphere',
    temperatureRange: { min: 8, max: 14 },
    totalCapacityMt: 120,
    availableCapacityMt: 74,
    rentalPricePerMtDay: 12.0,
    isAvailable: true,
    contactInfo: { phone: '+91-820-555-0185', email: 'udupi@coldsight.demo' }
  },
  {
    _id: 'fac-3',
    name: 'Kundapura Cold Vault',
    location: { city: 'Kundapura', address: 'Sangam Junction Bypass Rd, Kundapura', lat: 13.6316, lng: 74.69 },
    supportedCommodities: ['Pasteurized Milk', 'Tomato', 'Leafy Vegetables'],
    storageType: 'Chilled Cross-Dock',
    temperatureRange: { min: 1, max: 5 },
    totalCapacityMt: 65,
    availableCapacityMt: 19,
    rentalPricePerMtDay: 15.0,
    isAvailable: true,
    contactInfo: { phone: '+91-8254-550199', email: 'kundapura@coldsight.demo' }
  }
];

export const DEMO_RECORDS = {
  'CS-1024': [
    { sequenceNumber: 1, eventId: 'EVT-9f1a01', eventType: 'SHIPMENT_CREATED', actor: 'farmer@coldsight.demo', timestamp: hrsAgo(6), previousEventHash: 'GENESIS', currentEventHash: '4a9c8e12b7d40f31e2a98810c55f71d3e0b4a918c2d3e4f5a6b7c8d9e0f1a2b3', signatureStatus: 'VERIFIED', status: 'VERIFIED' },
    { sequenceNumber: 2, eventId: 'EVT-9f1a02', eventType: 'IOT_DEVICE_BOUND', actor: 'SYSTEM', timestamp: hrsAgo(5.8), previousEventHash: '4a9c8e12b7d40f31e2a98810c55f71d3e0b4a918c2d3e4f5a6b7c8d9e0f1a2b3', currentEventHash: '7c3b2a90f18e44d2a1b9c8d7e6f50123456789abcdef0123456789abcdef4412', signatureStatus: 'VERIFIED', status: 'VERIFIED' },
    { sequenceNumber: 3, eventId: 'EVT-9f1a03', eventType: 'AI_PREDICTION_RECORDED', actor: 'AI_SERVICE', timestamp: hrsAgo(1), previousEventHash: '7c3b2a90f18e44d2a1b9c8d7e6f50123456789abcdef0123456789abcdef4412', currentEventHash: 'e21d9b44a0c37718f2b4d6e8a0c2e4f613579bdf02468ace1122334455667788', signatureStatus: 'VERIFIED', status: 'VERIFIED' }
  ],
  'CS-1025': [
    { sequenceNumber: 1, eventId: 'EVT-8b2c01', eventType: 'SHIPMENT_CREATED', actor: 'farmer@coldsight.demo', timestamp: hrsAgo(6), previousEventHash: 'GENESIS', currentEventHash: '1f2e3d4c5b6a7980817263544536271809abcdef0123456789abcdef00112233', signatureStatus: 'VERIFIED', status: 'VERIFIED' },
    { sequenceNumber: 2, eventId: 'EVT-8b2c02', eventType: 'DOOR_OPEN_EVENT', actor: 'ESP32-SIM-FISH-01', timestamp: hrsAgo(5), previousEventHash: '1f2e3d4c5b6a7980817263544536271809abcdef0123456789abcdef00112233', currentEventHash: '9a8b7c6d5e4f302112233445566778899aabbccddeeff0011223344556677889', signatureStatus: 'VERIFIED', status: 'VERIFIED' },
    { sequenceNumber: 3, eventId: 'EVT-8b2c03', eventType: 'CRITICAL_TEMP_EXCURSION', actor: 'ESP32-SIM-FISH-01', timestamp: hrsAgo(3), previousEventHash: '9a8b7c6d5e4f302112233445566778899aabbccddeeff0011223344556677889', currentEventHash: 'bb44cc55dd66ee77ff8800112233445566778899aabbccddeeff102030405060', signatureStatus: 'VERIFIED', status: 'VERIFIED' },
    { sequenceNumber: 4, eventId: 'EVT-8b2c04', eventType: 'AI_PREDICTION_RECORDED', actor: 'AI_SERVICE', timestamp: minsAgo(2), previousEventHash: 'bb44cc55dd66ee77ff8800112233445566778899aabbccddeeff102030405060', currentEventHash: 'cc99dd88ee77ff6600112233445566778899aabbccddeeff9988776655443322', signatureStatus: 'VERIFIED', status: 'VERIFIED' }
  ]
};
