const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../src/app');
const { seedDemoData } = require('../src/seed/demoSeeder');
const { Shipment } = require('../src/models/Shipment');
const { CommodityProfile } = require('../src/models/CommodityProfile');
const { SensorReading } = require('../src/models/SensorReading');

let mongod;
let app;
let farmerToken;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await seedDemoData();
  app = createApp();

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'farmer@coldsight.demo', password: 'ColdSightDemo#2026' });
  farmerToken = loginRes.body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Decision Intelligence Engine, Economic Optimizer, Outcome Tracking & ESP32 Batch Sync', () => {
  test('Evaluates all 7 actions, A/B/C/D economics, Data Quality, and Karnataka buyers on CS-1001', async () => {
    const dashRes = await request(app).get('/api/decisions/dashboard');
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.body.data.kpis.totalActiveShipments).toBeGreaterThanOrEqual(5);

    const decRes = await request(app).get('/api/decisions/shipment/CS-1001');
    expect(decRes.statusCode).toBe(200);
    const d = decRes.body.data;
    expect(d.shipment.origin.name).toMatch(/Kundapura/i);
    expect(d.recommendations.length).toBe(7);
    expect(d.economicComparison.options.map((o) => o.optionKey)).toEqual(['A', 'B', 'C', 'D']);
    expect(d.dataQuality.score).toBeGreaterThan(0);
  });

  test('Hackathon scenario: CS-1001 excursion + delay triggers risk, rescues nearby buyers & tracks approval/outcome', async () => {
    await request(app)
      .post('/api/demo/step')
      .send({ injectEvent: 'excursion', shipmentCode: 'CS-1001' });
    await request(app)
      .post('/api/demo/step')
      .send({ injectEvent: 'delay', shipmentCode: 'CS-1001' });

    const decRes = await request(app).get('/api/decisions/shipment/CS-1001?refresh=true');
    expect(decRes.statusCode).toBe(200);
    const d = decRes.body.data;
    expect(['HIGH', 'CRITICAL', 'MODERATE']).toContain(d.prediction.spoilageRisk);
    expect(d.nearbyBuyers.length).toBeGreaterThanOrEqual(1);
    expect(d.nearbyBuyers[0].transportCostInr).toBeGreaterThan(0);
    expect(d.nearbyBuyers[0].netRecoveryInr).toBeGreaterThan(0);

    const appRes = await request(app)
      .post(`/api/decisions/shipment/${d.shipment._id}/approve`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        actionCode: 'FIND_NEARBY_BUYERS',
        decisionStatus: 'APPROVED',
        targetName: d.nearbyBuyers[0].buyerName,
        notes: 'Redirecting 500 kg tomato lot from Kundapura corridor'
      });
    expect(appRes.statusCode).toBe(201);
    const outcomeId = appRes.body.data._id;

    const outRes = await request(app)
      .post(`/api/decisions/outcomes/${outcomeId}/record`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        actualActionTaken: 'Sold to nearby Udupi buyer',
        quantityRecovered: 460,
        quantityDiscarded: 40,
        actualSellingPricePerUnit: 23,
        actualOperationalExpensesInr: 1200
      });
    expect(outRes.statusCode).toBe(200);
    expect(outRes.body.data.decisionStatus).toBe('OUTCOME_LOGGED');
    expect(outRes.body.data.actualNetRecoveryInr).toBe(460 * 23 - 1200);
  });

  test('Food safety constraint blocks selling high-hazard spoiled fish for human consumption', async () => {
    const fishProfile = await CommodityProfile.findOne({ name: /Fresh Fish/i });
    const cs1002 = await Shipment.findOne({ shipmentCode: 'CS-1002' });
    const nowMs = Date.now();
    await SensorReading.create([
      {
        shipmentId: cs1002._id,
        deviceId: cs1002.deviceId,
        temperatureC: fishProfile.excursionThresholds.criticalTempC + 10,
        humidityPct: 92,
        doorOpen: true,
        recordedAt: new Date(nowMs - 4 * 3600 * 1000),
        dataSource: 'IOT_SIMULATED',
        isDemoData: true
      },
      {
        shipmentId: cs1002._id,
        deviceId: cs1002.deviceId,
        temperatureC: fishProfile.excursionThresholds.criticalTempC + 12,
        humidityPct: 93,
        doorOpen: true,
        recordedAt: new Date(nowMs - 10 * 60 * 1000),
        dataSource: 'IOT_SIMULATED',
        isDemoData: true
      }
    ]);
    cs1002.latestRemainingShelfLifeHours = 0.8;
    cs1002.currentRiskLevel = 'CRITICAL';
    await cs1002.save();

    const decRes = await request(app).get('/api/decisions/shipment/CS-1002?refresh=true');
    expect(decRes.statusCode).toBe(200);
    expect(decRes.body.data.foodSafetyHold).toBe(true);
    expect(decRes.body.data.topRecommendation.actionCode).toBe('REQUEST_MANUAL_QUALITY_INSPECTION');

    const blockedSale = await request(app)
      .post(`/api/decisions/shipment/${cs1002._id}/approve`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ actionCode: 'SELL_EARLY', decisionStatus: 'APPROVED' });
    expect(blockedSale.statusCode).toBe(400);
    expect(blockedSale.body.error.code).toBe('FOOD_SAFETY_HOLD');
  });

  test('ESP32_DHT11_GPS_OLED batch offline sync ingests buffered telemetry chronologically', async () => {
    const tomatoProfile = await CommodityProfile.findOne({ name: /Tomato/i });
    const devRes = await request(app)
      .post('/api/devices')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        deviceId: 'ESP32-DHT11-OLED-99',
        name: 'Truck DHT11+GPS+OLED',
        hardwareType: 'ESP32_DHT11_GPS_OLED',
        isSimulatedDevice: false
      });
    expect(devRes.statusCode).toBe(201);
    const devKey = devRes.body.data.apiKey;

    const shipRes = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        commodityProfileId: tomatoProfile._id,
        quantity: 500,
        unit: 'kg',
        origin: { name: 'Kundapura Depot', lat: 13.6316, lng: 74.69 },
        destination: { name: 'Mangaluru Yard', lat: 12.9141, lng: 74.856 },
        expectedArrivalAt: new Date(Date.now() + 5 * 3600000).toISOString(),
        monitoringMode: 'iot',
        deviceId: devRes.body.data.device._id,
        baselinePricePerUnit: 25
      });
    expect(shipRes.statusCode).toBe(201);

    const now = Date.now();
    const batchRes = await request(app)
      .post('/api/sensors/ingest-batch')
      .set('X-Device-Id', 'ESP32-DHT11-OLED-99')
      .set('X-Device-Key', devKey)
      .send({
        readings: [
          { temperatureC: 11.2, humidityPct: 86, lat: 13.45, lng: 74.72, recordedAt: new Date(now - 600000).toISOString(), isSimulated: false },
          { temperatureC: 12.4, humidityPct: 87, lat: 13.34, lng: 74.74, recordedAt: new Date(now - 300000).toISOString(), isSimulated: false }
        ]
      });
    expect(batchRes.statusCode).toBe(201);
    expect(batchRes.body.data.syncedCount).toBe(2);
    expect(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']).toContain(batchRes.body.data.riskLevel);
  });
});
