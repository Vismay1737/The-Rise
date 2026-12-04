const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../src/app');
const { User } = require('../src/models/User');
const { ShipmentEvent } = require('../src/models/ShipmentEvent');
const { seedDemoData } = require('../src/seed/demoSeeder');

describe('COLD SIGHT Full Backend Integration & Security Suite', () => {
  let mongoServer;
  let app;
  let farmerToken;
  let transporterToken;
  let operatorToken;
  let adminToken;
  let tomatoProfileId;
  let createdShipmentId;
  let createdDeviceId = 'ESP32-TEST-01';
  let createdDeviceKey = 'super-secret-device-key-01';

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = createApp();

    const seedRes = await seedDemoData();
    expect(seedRes.seeded).toBe(true);

    const login = async (email) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'ColdSightDemo#2026' });
      expect(res.statusCode).toBe(200);
      return res.body.data.token;
    };

    farmerToken = await login('farmer@coldsight.demo');
    transporterToken = await login('transporter@coldsight.demo');
    operatorToken = await login('warehouse@coldsight.demo');
    adminToken = await login('admin@coldsight.demo');

    const comRes = await request(app)
      .get('/api/commodities')
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(comRes.statusCode).toBe(200);
    tomatoProfileId = comRes.body.data.find((c) => c.name === 'Tomato')._id;
  }, 120000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  test('Auth rejects invalid JWT and enforces RBAC on protected endpoints', async () => {
    const noToken = await request(app).get('/api/shipments');
    expect(noToken.statusCode).toBe(401);

    const badToken = await request(app)
      .get('/api/shipments')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.statusCode).toBe(401);

    // Farmer cannot create commodities (admin only)
    const farmerCreateCommodity = await request(app)
      .post('/api/commodities')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ name: 'Berry' });
    expect(farmerCreateCommodity.statusCode).toBe(403);

    // Farmer cannot view admin audit logs
    const farmerAudit = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(farmerAudit.statusCode).toBe(403);

    // Admin can view audit logs
    const adminAudit = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAudit.statusCode).toBe(200);

    // Transporter cannot create shipments
    const transporterCreate = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${transporterToken}`)
      .send({});
    expect(transporterCreate.statusCode).toBe(403);
  });

  test('Farmer creates shipment, registers IoT device, ingests excursion reading, and triggers alerts', async () => {
    const devRes = await request(app)
      .post('/api/devices')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        deviceId: createdDeviceId,
        name: 'Test ESP32 Unit',
        apiKey: createdDeviceKey,
        hardwareType: 'ESP32_DHT22',
        isSimulatedDevice: true
      });
    expect(devRes.statusCode).toBe(201);

    const shipRes = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        commodityProfileId: tomatoProfileId,
        quantity: 500,
        unit: 'kg',
        origin: { name: 'Kundapura Farm, Udupi', lat: 13.6316, lng: 74.69 },
        destination: { name: 'Mangaluru Market, KA', lat: 12.9141, lng: 74.856 },
        expectedArrivalAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        monitoringMode: 'iot',
        deviceId: devRes.body.data.device._id,
        baselinePricePerUnit: 2.5
      });
    expect(shipRes.statusCode).toBe(201);
    createdShipmentId = shipRes.body.data._id;

    // Invalid device key is rejected
    const badIngest = await request(app)
      .post('/api/sensors/ingest')
      .set('X-Device-Id', createdDeviceId)
      .set('X-Device-Key', 'wrong-key')
      .send({ temperatureC: 25.0 });
    expect(badIngest.statusCode).toBe(401);

    // Critical excursion reading generates alert & prediction
    const ingestRes = await request(app)
      .post('/api/sensors/ingest')
      .set('X-Device-Id', createdDeviceId)
      .set('X-Device-Key', createdDeviceKey)
      .send({
        temperatureC: 23.5,
        humidityPct: 72,
        doorOpen: true,
        lat: 13.3409,
        lng: 74.7421,
        isSimulated: true
      });
    expect(ingestRes.statusCode).toBe(201);
    expect(ingestRes.body.data.reading.dataSource).toBe('IOT_SIMULATED');
    expect(ingestRes.body.data.alertsGenerated).toBeGreaterThanOrEqual(2);
    expect(ingestRes.body.data.latestPrediction).toBeTruthy();
  });

  test('Intelligence endpoints: route comparison, dynamic pricing, and dashboard analytics', async () => {
    const routeRes = await request(app)
      .post('/api/routes/compare')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ shipmentId: createdShipmentId });
    expect(routeRes.statusCode).toBe(200);
    expect(routeRes.body.data.isSimulatedComparison).toBe(true);
    expect(routeRes.body.data.routes.length).toBeGreaterThanOrEqual(2);

    const priceRes = await request(app)
      .post('/api/pricing/recommend')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ shipmentId: createdShipmentId, marketReferencePrice: 2.8 });
    expect(priceRes.statusCode).toBe(201);
    expect(priceRes.body.data.isCommercialEstimateOnly).toBe(true);

    const dashRes = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.body.data.kpis.totalShipments).toBeGreaterThanOrEqual(4);
  });

  test('Marketplace enforces capacity bounds and operator-only approval', async () => {
    const facRes = await request(app)
      .post('/api/storage')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        name: 'Test Chill Facility',
        location: { address: '100 Coastal Hwy, Udupi', city: 'Kundapura', lat: 13.6316, lng: 74.69 },
        supportedCommodities: ['Tomato'],
        storageType: 'chilled',
        temperatureRange: { min: 10, max: 13 },
        totalCapacityMt: 10,
        availableCapacityMt: 5,
        rentalPricePerMtDay: 15
      });
    expect(facRes.statusCode).toBe(201);
    const facId = facRes.body.data._id;

    // Exceeding available capacity fails
    const overBook = await request(app)
      .post(`/api/storage/${facId}/requests`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        commodityName: 'Tomato',
        requestedCapacityMt: 8,
        startDate: new Date().toISOString(),
        durationDays: 2
      });
    expect(overBook.statusCode).toBe(400);

    // Valid request & operator approval reduces available capacity
    const reqRes = await request(app)
      .post(`/api/storage/${facId}/requests`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        shipmentId: createdShipmentId,
        commodityName: 'Tomato',
        requestedCapacityMt: 3,
        startDate: new Date().toISOString(),
        durationDays: 2
      });
    expect(reqRes.statusCode).toBe(201);
    const reqId = reqRes.body.data._id;

    // Farmer cannot approve own request
    const farmerApprove = await request(app)
      .patch(`/api/storage/requests/${reqId}`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ status: 'approved' });
    expect(farmerApprove.statusCode).toBe(403);

    const opApprove = await request(app)
      .patch(`/api/storage/requests/${reqId}`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ status: 'approved', operatorResponse: 'Bay 2 reserved.' });
    expect(opApprove.statusCode).toBe(200);
    expect(opApprove.body.data.status).toBe('approved');

    const facCheck = await request(app)
      .get(`/api/storage/${facId}`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(facCheck.body.data.availableCapacityMt).toBe(2);
  });

  test('Hash-chain & Ed25519 verification passes intact chains and detects database tampering', async () => {
    const validVerify = await request(app)
      .post(`/api/shipments/${createdShipmentId}/records/verify`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(validVerify.statusCode).toBe(200);
    expect(validVerify.body.data.isChainIntact).toBe(true);
    expect(validVerify.body.data.totalEvents).toBeGreaterThanOrEqual(2);

    // Simulate malicious DB tampering of eventData on sequence 1
    await ShipmentEvent.updateOne(
      { shipmentId: createdShipmentId, sequenceNumber: 1 },
      { $set: { 'eventData.quantity': 999999 } }
    );

    const tamperedVerify = await request(app)
      .post(`/api/shipments/${createdShipmentId}/records/verify`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(tamperedVerify.statusCode).toBe(200);
    expect(tamperedVerify.body.data.isChainIntact).toBe(false);
    expect(tamperedVerify.body.data.modifiedCount).toBe(1);
    expect(tamperedVerify.body.data.records[0].status).toBe('MODIFIED_RECORD');

    // Trust report clearly includes verification result and provenance counts
    const reportRes = await request(app)
      .get(`/api/shipments/${createdShipmentId}/trust-report`)
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(reportRes.statusCode).toBe(200);
    expect(reportRes.body.data.provenanceSummary.unverifiedOrTamperedEvents).toBe(1);
  });
});
