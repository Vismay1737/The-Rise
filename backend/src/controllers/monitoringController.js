const crypto = require('node:crypto');
const { IoTDevice } = require('../models/IoTDevice');
const { Shipment } = require('../models/Shipment');
const { CommodityProfile } = require('../models/CommodityProfile');
const { SensorReading } = require('../models/SensorReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { hashDeviceKey } = require('../middleware/auth');
const { evaluateReadingAndAlert } = require('../services/monitoringService');
const { runShipmentPrediction } = require('../services/predictionService');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function registerDevice(req, res, next) {
  try {
    const rawKey = req.body.apiKey || crypto.randomBytes(20).toString('hex');
    const apiKeyHash = hashDeviceKey(rawKey);

    const device = await IoTDevice.create({
      deviceId: req.body.deviceId,
      name: req.body.name,
      apiKeyHash,
      hardwareType: req.body.hardwareType,
      supportsDoorSensor: req.body.supportsDoorSensor,
      supportsGps: req.body.supportsGps,
      isSimulatedDevice: req.body.isSimulatedDevice,
      assignedShipmentId: req.body.assignedShipmentId || null,
      ownerId: req.user._id
    });

    await recordAudit({
      req,
      actor: req.user,
      action: 'IOT_DEVICE_REGISTERED',
      resourceType: 'IoTDevice',
      resourceId: device._id,
      statusCode: 201
    });

    return res.status(201).json({
      success: true,
      data: {
        device,
        apiKey: rawKey,
        note: 'Store apiKey securely; it will not be shown again.'
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function listDevices(_req, res, next) {
  try {
    const devices = await IoTDevice.find()
      .populate('assignedShipmentId', 'shipmentCode commodityName status')
      .sort({ createdAt: -1 });
    return res.json({ success: true, data: devices });
  } catch (err) {
    return next(err);
  }
}

async function ingestReading(req, res, next) {
  try {
    const device = req.iotDevice;
    let shipment = null;

    if (req.body.shipmentCode) {
      shipment = await Shipment.findOne({ shipmentCode: req.body.shipmentCode });
    } else if (device.assignedShipmentId) {
      shipment = await Shipment.findById(device.assignedShipmentId);
    }

    if (!shipment) {
      return next(new AppError('No shipment assigned to this IoT device', 404, 'SHIPMENT_NOT_FOUND'));
    }

    if (device.isDemoData && !shipment.isDemoData) {
      return next(
        new AppError(
          'Demo IoT devices are isolated and cannot ingest readings into non-demo shipments',
          403,
          'DEMO_ISOLATION_VIOLATION'
        )
      );
    }

    const profile = await CommodityProfile.findById(shipment.commodityProfileId);
    if (!profile) {
      return next(new AppError('Shipment commodity profile missing', 500, 'PROFILE_MISSING'));
    }

    const isSimulated = Boolean(req.body.isSimulated || device.isSimulatedDevice);
    const dataSource = isSimulated ? 'IOT_SIMULATED' : 'IOT_MEASURED';
    const recordedAt = req.body.recordedAt ? new Date(req.body.recordedAt) : new Date();

    const reading = await SensorReading.create({
      shipmentId: shipment._id,
      deviceId: device._id,
      temperatureC: req.body.temperatureC,
      secondaryTempC: req.body.secondaryTempC ?? null,
      humidityPct: req.body.humidityPct ?? null,
      doorOpen: req.body.doorOpen ?? null,
      batteryPct: req.body.batteryPct ?? null,
      recordedAt,
      dataSource,
      isDemoData: Boolean(shipment.isDemoData),
      isValid: true
    });

    device.status = 'online';
    device.lastSeenAt = new Date();
    device.assignedShipmentId = shipment._id;
    await device.save();

    if (typeof req.body.lat === 'number' && typeof req.body.lng === 'number') {
      await ShipmentLocation.create({
        shipmentId: shipment._id,
        lat: req.body.lat,
        lng: req.body.lng,
        speedKmh: req.body.speedKmh ?? 45,
        locationSource: isSimulated ? 'GPS_SIMULATED' : 'GPS_MEASURED',
        recordedAt
      });
    }

    const alerts = await evaluateReadingAndAlert({ shipment, profile, reading });

    // Refresh prediction when an alert fires or on every 3rd reading
    const readingCount = await SensorReading.countDocuments({ shipmentId: shipment._id });
    let predictionResult = null;
    if (alerts.length > 0 || readingCount % 3 === 1) {
      predictionResult = await runShipmentPrediction(shipment, null);
    }

    return res.status(201).json({
      success: true,
      data: {
        reading,
        alertsGenerated: alerts.length,
        latestPrediction: predictionResult?.prediction || null,
        riskLevel: shipment.currentRiskLevel,
        remainingShelfLifeHours: shipment.latestRemainingShelfLifeHours
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function ingestBatch(req, res, next) {
  try {
    const device = req.iotDevice;
    const batch = [...req.body.readings].sort(
      (a, b) => new Date(a.recordedAt || Date.now()) - new Date(b.recordedAt || Date.now())
    );

    const firstCode = batch.find((r) => r.shipmentCode)?.shipmentCode;
    let shipment = firstCode
      ? await Shipment.findOne({ shipmentCode: firstCode })
      : device.assignedShipmentId
        ? await Shipment.findById(device.assignedShipmentId)
        : null;

    if (!shipment) {
      return next(new AppError('No shipment assigned to this IoT device', 404, 'SHIPMENT_NOT_FOUND'));
    }
    if (device.isDemoData && !shipment.isDemoData) {
      return next(
        new AppError(
          'Demo IoT devices are isolated and cannot ingest readings into non-demo shipments',
          403,
          'DEMO_ISOLATION_VIOLATION'
        )
      );
    }

    const profile = await CommodityProfile.findById(shipment.commodityProfileId);
    if (!profile) {
      return next(new AppError('Shipment commodity profile missing', 500, 'PROFILE_MISSING'));
    }

    let alertsGenerated = 0;
    const createdReadings = [];
    for (const item of batch) {
      const isSimulated = Boolean(item.isSimulated || device.isSimulatedDevice);
      const dataSource = isSimulated ? 'IOT_SIMULATED' : 'IOT_MEASURED';
      const recordedAt = item.recordedAt ? new Date(item.recordedAt) : new Date();
      const reading = await SensorReading.create({
        shipmentId: shipment._id,
        deviceId: device._id,
        temperatureC: item.temperatureC,
        secondaryTempC: item.secondaryTempC ?? null,
        humidityPct: item.humidityPct ?? null,
        doorOpen: item.doorOpen ?? null,
        batteryPct: item.batteryPct ?? null,
        recordedAt,
        dataSource,
        isDemoData: Boolean(shipment.isDemoData),
        isValid: true
      });
      createdReadings.push(reading);

      if (typeof item.lat === 'number' && typeof item.lng === 'number') {
        await ShipmentLocation.create({
          shipmentId: shipment._id,
          lat: item.lat,
          lng: item.lng,
          speedKmh: item.speedKmh ?? 45,
          locationSource: isSimulated ? 'GPS_SIMULATED' : 'GPS_MEASURED',
          isDemoData: Boolean(shipment.isDemoData),
          recordedAt
        });
      }

      const alerts = await evaluateReadingAndAlert({ shipment, profile, reading });
      alertsGenerated += alerts.length;
    }

    device.status = 'online';
    device.lastSeenAt = new Date();
    device.assignedShipmentId = shipment._id;
    await device.save();

    const predictionResult = await runShipmentPrediction(shipment, null);

    return res.status(201).json({
      success: true,
      data: {
        syncedCount: createdReadings.length,
        alertsGenerated,
        latestPrediction: predictionResult?.prediction || null,
        riskLevel: shipment.currentRiskLevel,
        remainingShelfLifeHours: shipment.latestRemainingShelfLifeHours
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  registerDevice,
  listDevices,
  ingestReading,
  ingestBatch
};
