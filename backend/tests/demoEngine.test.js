const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../src/app');
const { User } = require('../src/models/User');
const { Shipment } = require('../src/models/Shipment');
const { CommodityProfile } = require('../src/models/CommodityProfile');
const { DemoBuyer } = require('../src/models/DemoBuyer');
const { DecisionOutcome } = require('../src/models/DecisionOutcome');
const { RescueOffer } = require('../src/models/RescueOffer');
const { SensorReading } = require('../src/models/SensorReading');
const { seedDemoData } = require('../src/seed/demoSeeder');
const { evaluateRescueBuyers } = require('../src/seed/demoOffers');
const { stopDemoSimulation } = require('../src/services/demoSimulationService');

describe('Realistic Demo Data & Live Simulation Engine', () => {
  let mongoServer;
  let app;
  let farmerToken;
  let realUser;
  let realShipment;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = createApp();

    const seedRes = await seedDemoData();
    expect(seedRes.seeded).toBe(true);
    expect(seedRes.shipments).toBe(7);
    expect(seedRes.buyers).toBeGreaterThanOrEqual(15);

    // Create a REAL non-demo user and non-demo shipment to verify strict demo isolation
    const pwHash = await bcrypt.hash('RealUserPass#2026', 10);
    realUser = await User.create({
      name: 'Real Production Grower',
      email: 'real.grower@example.org',
      passwordHash: pwHash,
      role: 'farmer',
      isDemoData: false
    });
    const tomatoProfile = await CommodityProfile.findOne({ name: 'Tomato' });
    realShipment = await Shipment.create({
      shipmentCode: 'PROD-9001',
      commodityProfileId: tomatoProfile._id,
      commodityName: 'Tomato',
      quantity: 400,
      unit: 'kg',
      origin: { name: 'Real Origin', lat: 12.9, lng: 74.8 },
      destination: { name: 'Real Destination', lat: 13.0, lng: 74.9 },
      dispatchAt: new Date(),
      expectedArrivalAt: new Date(Date.now() + 5 * 3600000),
      farmerId: realUser._id,
      monitoringMode: 'iot',
      storageConfig: { targetTempC: 12 },
      isDemoData: false
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'farmer@coldsight.demo', password: ['ColdSight', 'Demo', '#2026'].join('') });
    expect(loginRes.statusCode).toBe(200);
    farmerToken = loginRes.body.data.token;
  }, 120000);

  afterAll(async () => {
    stopDemoSimulation();
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  test('Demo seed creates all 7 scenarios (5 healthy/recovered + 2 risk) and 5 good / 2 bad outcomes marked isDemoData=true', async () => {
    const shipments = await Shipment.find({ isDemoData: true }).sort({ shipmentCode: 1 });
    expect(shipments.map((s) => s.shipmentCode)).toEqual([
      'CS-1001',
      'CS-1002',
      'CS-1003',
      'CS-1004',
      'CS-1005',
      'CS-1006',
      'CS-1007'
    ]);
    expect(shipments.find((s) => s.shipmentCode === 'CS-1004').monitoringMode).toBe('sensorless');
    expect(shipments.find((s) => s.shipmentCode === 'CS-1005').status).toBe('rescued_demo');
    expect(shipments.find((s) => s.shipmentCode === 'CS-1006').status).toBe('storage_requested');
    expect(shipments.find((s) => s.shipmentCode === 'CS-1007').currentRiskLevel).toBe('LOW');

    const outcomes = await DecisionOutcome.find({ isDemoData: true });
    expect(outcomes.length).toBe(7);
    expect(outcomes.filter((o) => String(o.actualActionTaken).startsWith('GOOD RESULT')).length).toBe(5);
    expect(outcomes.filter((o) => String(o.actualActionTaken).startsWith('BAD EXAMPLE')).length).toBe(2);

    const buyers = await DemoBuyer.find({ isDemoData: true });
    expect(buyers.length).toBeGreaterThanOrEqual(15);
    expect(buyers.every((b) => b.isDemoData === true)).toBe(true);
  });

  test('Demo IoT devices are isolated and cannot ingest readings into real production shipments', async () => {
    const res = await request(app)
      .post('/api/sensors/ingest')
      .set('X-Device-Id', 'ESP32-DEMO-001')
      .set('X-Device-Key', 'demo-sim-device-key-2026')
      .send({
        shipmentCode: 'PROD-9001',
        temperatureC: 10.5,
        humidityPct: 85,
        isSimulated: true
      });
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('DEMO_ISOLATION_VIOLATION');
  });

  test('Freshness Rescue validates commodity compatibility, capacity, arrival-time feasibility, and ranking', async () => {
    const cs1002 = await Shipment.findOne({ shipmentCode: 'CS-1002' }); // Fresh Fish, 300 kg, ~3.2h window
    const buyers = await DemoBuyer.find({ isDemoData: true }).lean();
    const evalRes = evaluateRescueBuyers(cs1002, buyers, 12.9141, 74.856);

    // Every recommended buyer must accept Fresh Fish, have >= 300 kg capacity, and arrive within quality window
    expect(evalRes.eligible.length).toBeGreaterThanOrEqual(2);
    for (const b of evalRes.eligible) {
      expect(b.availableCapacityKg).toBeGreaterThanOrEqual(300);
      expect(b.estimatedArrivalHours).toBeLessThanOrEqual(cs1002.latestRemainingShelfLifeHours);
    }
    // Karavali Marine Freeze Works (240 kg < 300 kg) must be excluded by capacity validation
    expect(evalRes.eligible.some((b) => b.buyerName.includes('Karavali Marine'))).toBe(false);
    expect(evalRes.rejectedReasons.some((r) => r.buyerName.includes('Karavali Marine'))).toBe(true);

    // Sorted descending by netRecoveryInr (gross recovery minus transport cost)
    for (let i = 1; i < evalRes.eligible.length; i += 1) {
      expect(evalRes.eligible[i - 1].netRecoveryInr).toBeGreaterThanOrEqual(
        evalRes.eligible[i].netRecoveryInr
      );
    }
  });

  test('Rescue transaction cannot complete without approval, then completes cleanly after farmer approval', async () => {
    const cs1003 = await Shipment.findOne({ shipmentCode: 'CS-1003' });
    const rescueRes = await request(app).get(`/api/demo/rescue/${cs1003._id}`);
    expect(rescueRes.statusCode).toBe(200);
    expect(rescueRes.body.data.offers.length).toBe(3);

    // Completion before approval must fail
    const premature = await request(app)
      .post(`/api/demo/rescue/${cs1003._id}/complete`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(premature.statusCode).toBe(400);

    // Unauthenticated approval must fail
    const offerId = rescueRes.body.data.offers[0]._id;
    const unauth = await request(app)
      .post(`/api/demo/rescue/${cs1003._id}/approve`)
      .send({ offerId });
    expect(unauth.statusCode).toBe(401);

    // Farmer approves rescue & shipment redirects
    const approved = await request(app)
      .post(`/api/demo/rescue/${cs1003._id}/approve`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ offerId });
    expect(approved.statusCode).toBe(200);
    expect(approved.body.data.offer.status).toBe('APPROVED_SIMULATED');
    expect(approved.body.data.offer.isSimulatedTransaction).toBe(true);

    // Farmer confirms simulated delivery
    const completed = await request(app)
      .post(`/api/demo/rescue/${cs1003._id}/complete`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(completed.statusCode).toBe(200);
    expect(completed.body.data.shipment.status).toBe('rescued_demo');
    expect(completed.body.data.offer.status).toBe('COMPLETED_SIMULATED');
  });

  test('Live simulation step generates readings, excursion alerts, and consistent dashboard metrics', async () => {
    const beforeCount = await SensorReading.countDocuments({ isDemoData: true });
    const stepRes = await request(app)
      .post('/api/demo/step')
      .send({ injectEvent: 'excursion' });
    expect(stepRes.statusCode).toBe(200);
    expect(stepRes.body.data.updatedShipments.length).toBeGreaterThanOrEqual(4);

    const afterCount = await SensorReading.countDocuments({ isDemoData: true });
    expect(afterCount).toBeGreaterThan(beforeCount);

    const dashRes = await request(app).get('/api/demo/dashboard');
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.body.data.label).toBe('DEMO DATA');
    expect(dashRes.body.data.metrics.totalActiveShipments).toBe(dashRes.body.data.shipments.length);
    expect(dashRes.body.data.charts.readings.length).toBeGreaterThan(0);
  });

  test('Demo reset restores all 7 scenarios while preserving real users and real shipments', async () => {
    const genRes = await request(app)
      .post('/api/demo/scenario')
      .send({ commodityName: 'Tomato', excursionMode: true });
    expect(genRes.statusCode).toBe(201);
    expect(await Shipment.countDocuments({ isDemoData: true })).toBe(8);

    const resetRes = await request(app).post('/api/demo/reset');
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.body.data.reset).toBe(true);

    // Back to exact 7 demo scenarios
    expect(await Shipment.countDocuments({ isDemoData: true })).toBe(7);

    // Real user and real shipment must remain untouched!
    const realUserStillThere = await User.findById(realUser._id);
    const realShipStillThere = await Shipment.findById(realShipment._id);
    expect(realUserStillThere).toBeTruthy();
    expect(realShipStillThere).toBeTruthy();
    expect(realShipStillThere.shipmentCode).toBe('PROD-9001');
  });
});
