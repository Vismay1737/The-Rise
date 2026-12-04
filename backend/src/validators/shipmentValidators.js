const { z } = require('zod');
const { SHIPMENT_STATUSES, MONITORING_MODES } = require('../models/Shipment');

const geoPointSchema = z.object({
  name: z.string().trim().min(2).max(120),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

const createShipmentSchema = z.object({
  commodityProfileId: z.string().min(1),
  variety: z.string().trim().max(80).optional(),
  quantity: z.number().positive(),
  unit: z.string().trim().min(1).max(20).default('kg'),
  origin: geoPointSchema,
  destination: geoPointSchema,
  dispatchAt: z.string().datetime({ offset: true }).or(z.date()).optional(),
  expectedArrivalAt: z.string().datetime({ offset: true }).or(z.date()),
  transporterId: z.string().optional().nullable(),
  monitoringMode: z.enum(MONITORING_MODES).default('iot'),
  deviceId: z.string().optional().nullable(),
  storageConfig: z
    .object({
      targetTempC: z.number().optional(),
      targetHumidityPct: z.number().min(0).max(100).optional().nullable(),
      coolingUnitType: z.string().max(80).optional()
    })
    .optional(),
  baselinePricePerUnit: z.number().min(0).optional().default(2.0),
  currency: z.string().max(10).optional().default('USD'),
  notes: z.string().max(1000).optional().default('')
});

const updateShipmentSchema = z.object({
  status: z.enum(SHIPMENT_STATUSES).optional(),
  transporterId: z.string().optional().nullable(),
  deviceId: z.string().optional().nullable(),
  monitoringMode: z.enum(MONITORING_MODES).optional(),
  delayMinutes: z.number().min(0).optional(),
  expectedArrivalAt: z.string().datetime({ offset: true }).optional(),
  notes: z.string().max(1000).optional()
});

const locationUpdateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).optional().default(50),
  heading: z.number().min(0).max(360).optional().default(0),
  locationSource: z.enum(['GPS_MEASURED', 'GPS_SIMULATED', 'ROUTE_INTERPOLATED']).optional().default('GPS_SIMULATED'),
  delayMinutes: z.number().min(0).optional().default(0),
  recordedAt: z.string().datetime({ offset: true }).optional()
});

const sensorIngestSchema = z.object({
  deviceId: z.string().min(1).optional(),
  shipmentCode: z.string().optional(),
  temperatureC: z.number().min(-60).max(80),
  secondaryTempC: z.number().min(-60).max(80).optional().nullable(),
  humidityPct: z.number().min(0).max(100).optional().nullable(),
  doorOpen: z.boolean().optional().nullable(),
  batteryPct: z.number().min(0).max(100).optional().nullable(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  speedKmh: z.number().min(0).optional(),
  recordedAt: z.string().datetime({ offset: true }).optional(),
  isSimulated: z.boolean().optional().default(false)
});

const registerDeviceSchema = z.object({
  deviceId: z.string().trim().min(3).max(60),
  name: z.string().trim().min(2).max(100),
  apiKey: z.string().min(12).max(128).optional(),
  hardwareType: z
    .enum(['ESP32_DHT11', 'ESP32_DHT11_GPS_OLED', 'ESP32_DHT22', 'ESP32_DHT22_DS18B20', 'SIMULATOR'])
    .default('ESP32_DHT11_GPS_OLED'),
  supportsDoorSensor: z.boolean().optional().default(true),
  supportsGps: z.boolean().optional().default(true),
  isSimulatedDevice: z.boolean().optional().default(false),
  assignedShipmentId: z.string().optional().nullable()
});

const sensorBatchIngestSchema = z.object({
  readings: z.array(sensorIngestSchema).min(1).max(100)
});

module.exports = {
  createShipmentSchema,
  updateShipmentSchema,
  locationUpdateSchema,
  sensorIngestSchema,
  sensorBatchIngestSchema,
  registerDeviceSchema
};
