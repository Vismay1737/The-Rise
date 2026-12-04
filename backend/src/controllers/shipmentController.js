const crypto = require('node:crypto');
const { Shipment } = require('../models/Shipment');
const { CommodityProfile } = require('../models/CommodityProfile');
const { IoTDevice } = require('../models/IoTDevice');
const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { Alert } = require('../models/Alert');
const { Prediction } = require('../models/Prediction');
const { Recommendation } = require('../models/Recommendation');
const { assertShipmentAccess } = require('../utils/shipmentAccess');
const { appendShipmentEvent, verifyShipmentChain } = require('../services/cryptoRecordService');
const { fetchExternalWeather, estimateCargoExposureTemp } = require('../services/weatherService');
const { summarizeMonitoringState } = require('../services/monitoringService');
const { runShipmentPrediction } = require('../services/predictionService');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function generateShipmentCode() {
  const rand = crypto.randomInt(1000, 9999);
  const code = `CS-${rand}`;
  const exists = await Shipment.exists({ shipmentCode: code });
  return exists ? `CS-${Date.now().toString().slice(-6)}` : code;
}

async function createShipment(req, res, next) {
  try {
    const body = req.body;
    const profile = await CommodityProfile.findById(body.commodityProfileId);
    if (!profile) {
      return next(new AppError('Commodity profile not found', 404, 'COMMODITY_NOT_FOUND'));
    }

    let deviceObjId = null;
    if (body.deviceId) {
      const device = await IoTDevice.findOne({
        $or: [{ _id: body.deviceId.match(/^[0-9a-fA-F]{24}$/) ? body.deviceId : null }, { deviceId: body.deviceId }]
      });
      if (!device) {
        return next(new AppError('IoT device not found', 404, 'DEVICE_NOT_FOUND'));
      }
      deviceObjId = device._id;
    }

    const shipmentCode = await generateShipmentCode();
    const targetTempC = body.storageConfig?.targetTempC ?? profile.referenceTempC;
    const targetHumidityPct =
      body.storageConfig?.targetHumidityPct ??
      (profile.recommendedHumidityRange?.applicable
        ? (profile.recommendedHumidityRange.min + profile.recommendedHumidityRange.max) / 2
        : null);

    const shipment = await Shipment.create({
      shipmentCode,
      commodityProfileId: profile._id,
      commodityName: profile.name,
      variety: body.variety || profile.variety,
      quantity: body.quantity,
      unit: body.unit,
      origin: body.origin,
      destination: body.destination,
      dispatchAt: body.dispatchAt ? new Date(body.dispatchAt) : new Date(),
      expectedArrivalAt: new Date(body.expectedArrivalAt),
      farmerId: req.user._id,
      transporterId: body.transporterId || null,
      monitoringMode: body.monitoringMode,
      deviceId: deviceObjId,
      storageConfig: {
        targetTempC,
        targetHumidityPct,
        coolingUnitType: body.storageConfig?.coolingUnitType || 'Refrigerated Truck'
      },
      baselinePricePerUnit: body.baselinePricePerUnit ?? 2.0,
      currency: body.currency || 'USD',
      latestRemainingShelfLifeHours: profile.baselineShelfLifeHours,
      notes: body.notes || ''
    });

    if (deviceObjId) {
      await IoTDevice.findByIdAndUpdate(deviceObjId, { assignedShipmentId: shipment._id });
    }

    await ShipmentLocation.create({
      shipmentId: shipment._id,
      lat: shipment.origin.lat,
      lng: shipment.origin.lng,
      speedKmh: 0,
      locationSource: shipment.monitoringMode === 'iot' ? 'GPS_SIMULATED' : 'ROUTE_INTERPOLATED',
      recordedAt: shipment.dispatchAt
    });

    await appendShipmentEvent({
      shipmentId: shipment._id,
      eventType: 'SHIPMENT_CREATED',
      actorId: String(req.user._id),
      actorRole: req.user.role,
      provenance: 'VERIFIED_SYSTEM',
      eventData: {
        shipmentCode: shipment.shipmentCode,
        commodity: profile.name,
        quantity: shipment.quantity,
        unit: shipment.unit,
        monitoringMode: shipment.monitoringMode,
        origin: shipment.origin.name,
        destination: shipment.destination.name
      }
    });

    await recordAudit({
      req,
      actor: req.user,
      action: 'SHIPMENT_CREATED',
      resourceType: 'Shipment',
      resourceId: shipment._id,
      statusCode: 201
    });

    return res.status(201).json({ success: true, data: shipment });
  } catch (err) {
    return next(err);
  }
}

async function listShipments(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const filter = {};

    if (req.user.role === 'farmer') filter.farmerId = req.user._id;
    else if (req.user.role === 'transporter') filter.transporterId = req.user._id;

    if (req.query.status) filter.status = req.query.status;
    if (req.query.risk) filter.currentRiskLevel = req.query.risk;
    if (req.query.mode) filter.monitoringMode = req.query.mode;

    const [shipments, total] = await Promise.all([
      Shipment.find(filter)
        .populate('farmerId', 'name email organization')
        .populate('transporterId', 'name email organization')
        .populate('deviceId', 'deviceId name status isSimulatedDevice lastSeenAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Shipment.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: shipments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
    });
  } catch (err) {
    return next(err);
  }
}

async function getShipment(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id)
      .populate('commodityProfileId')
      .populate('farmerId', 'name email organization phone')
      .populate('transporterId', 'name email organization phone')
      .populate('deviceId', 'deviceId name hardwareType status isSimulatedDevice supportsDoorSensor lastSeenAt');

    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment.toObject({ virtuals: false, transform: undefined }));

    const [latestLocation, latestPrediction, latestRecommendation, openAlertsCount] = await Promise.all([
      ShipmentLocation.findOne({ shipmentId: shipment._id }).sort({ recordedAt: -1 }).lean(),
      Prediction.findOne({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean(),
      Recommendation.findOne({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean(),
      Alert.countDocuments({ shipmentId: shipment._id, acknowledged: false })
    ]);

    return res.json({
      success: true,
      data: {
        shipment,
        latestLocation,
        latestPrediction,
        latestRecommendation,
        openAlertsCount
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function updateShipment(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    if (req.user.role === 'transporter') {
      const allowedTransporterFields = ['status', 'delayMinutes', 'notes'];
      for (const k of Object.keys(req.body)) {
        if (!allowedTransporterFields.includes(k)) {
          return next(new AppError(`Transporters cannot modify '${k}'`, 403, 'FORBIDDEN'));
        }
      }
    }

    const prevStatus = shipment.status;
    Object.assign(shipment, req.body);
    if (req.body.status === 'completed' && !shipment.actualArrivalAt) {
      shipment.actualArrivalAt = new Date();
    }
    await shipment.save();

    if (req.body.status && req.body.status !== prevStatus) {
      await appendShipmentEvent({
        shipmentId: shipment._id,
        eventType: 'SHIPMENT_STATUS_UPDATED',
        actorId: String(req.user._id),
        actorRole: req.user.role,
        provenance: 'VERIFIED_SYSTEM',
        eventData: { fromStatus: prevStatus, toStatus: shipment.status, delayMinutes: shipment.delayMinutes }
      });
    }

    await recordAudit({
      req,
      actor: req.user,
      action: 'SHIPMENT_UPDATED',
      resourceType: 'Shipment',
      resourceId: shipment._id
    });

    return res.json({ success: true, data: shipment });
  } catch (err) {
    return next(err);
  }
}

async function updateLocation(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const loc = await ShipmentLocation.create({
      shipmentId: shipment._id,
      ...req.body,
      recordedAt: req.body.recordedAt ? new Date(req.body.recordedAt) : new Date()
    });

    if (req.body.delayMinutes !== undefined) {
      shipment.delayMinutes = req.body.delayMinutes;
      await shipment.save();
    }

    return res.status(201).json({ success: true, data: loc });
  } catch (err) {
    return next(err);
  }
}

async function getTimeline(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const [locations, alerts, predictions, events] = await Promise.all([
      ShipmentLocation.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).limit(100).lean(),
      Alert.find({ shipmentId: shipment._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Prediction.find({ shipmentId: shipment._id }).sort({ createdAt: -1 }).limit(20).lean(),
      verifyShipmentChain(shipment._id)
    ]);

    return res.json({
      success: true,
      data: {
        shipmentCode: shipment.shipmentCode,
        locations,
        alerts,
        predictions,
        events: events.records
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function getReadings(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id).populate('commodityProfileId').populate('deviceId');
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const limit = Math.min(500, Math.max(1, Number(req.query.limit || 100)));
    const readings = await SensorReading.find({ shipmentId: shipment._id })
      .sort({ recordedAt: -1 })
      .limit(limit)
      .lean();

    const summary = summarizeMonitoringState(
      readings,
      shipment.commodityProfileId,
      shipment.deviceId
    );

    return res.json({
      success: true,
      data: {
        monitoringMode: shipment.monitoringMode,
        summary,
        readings: readings.reverse()
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function getEnvironment(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const estimates = await EnvironmentalReading.find({ shipmentId: shipment._id })
      .sort({ recordedAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      success: true,
      data: {
        monitoringMode: shipment.monitoringMode,
        disclaimer:
          'External weather estimates are NOT actual internal cargo temperature measurements.',
        estimates: estimates.reverse()
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function refreshEnvironment(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const latestLoc = await ShipmentLocation.findOne({ shipmentId: shipment._id })
      .sort({ recordedAt: -1 })
      .lean();

    const lat = latestLoc?.lat ?? (shipment.origin.lat + shipment.destination.lat) / 2;
    const lng = latestLoc?.lng ?? (shipment.origin.lng + shipment.destination.lng) / 2;
    const weather = await fetchExternalWeather(lat, lng);
    const estCargoTemp = estimateCargoExposureTemp(
      weather.ambientTempC,
      shipment.storageConfig.targetTempC,
      shipment.delayMinutes,
      shipment.storageConfig.coolingUnitType
    );

    const reading = await EnvironmentalReading.create({
      shipmentId: shipment._id,
      location: { lat, lng },
      ambientTempC: weather.ambientTempC,
      ambientHumidityPct: weather.ambientHumidityPct,
      weatherCondition: weather.weatherCondition,
      trafficDelayMinutes: shipment.delayMinutes || 0,
      estimatedCargoExposureTempC: estCargoTemp,
      dataSource: weather.dataSource,
      providerName: weather.providerName,
      recordedAt: new Date()
    });

    await appendShipmentEvent({
      shipmentId: shipment._id,
      eventType: 'SENSORLESS_WEATHER_ESTIMATE',
      actorId: String(req.user._id),
      actorRole: req.user.role,
      provenance: 'EXTERNAL_ESTIMATE',
      eventData: {
        ambientTempC: weather.ambientTempC,
        estimatedCargoExposureTempC: estCargoTemp,
        dataSource: weather.dataSource
      }
    });

    const predictionResult = await runShipmentPrediction(shipment, req.user);

    return res.status(201).json({
      success: true,
      data: {
        environmentalReading: reading,
        prediction: predictionResult.prediction,
        recommendation: predictionResult.recommendation
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function getShipmentPredictions(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const predictions = await Prediction.find({ shipmentId: shipment._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.json({ success: true, data: predictions });
  } catch (err) {
    return next(err);
  }
}

async function getShipmentRecommendations(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const recommendations = await Recommendation.find({ shipmentId: shipment._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return res.json({ success: true, data: recommendations });
  } catch (err) {
    return next(err);
  }
}

async function getShipmentRecords(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const verification = await verifyShipmentChain(shipment._id);
    return res.json({ success: true, data: verification });
  } catch (err) {
    return next(err);
  }
}

async function verifyShipmentRecords(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const verification = await verifyShipmentChain(shipment._id);
    await recordAudit({
      req,
      actor: req.user,
      action: 'SHIPMENT_CHAIN_VERIFIED',
      resourceType: 'Shipment',
      resourceId: shipment._id,
      details: { isChainIntact: verification.isChainIntact, totalEvents: verification.totalEvents }
    });
    return res.json({ success: true, data: verification });
  } catch (err) {
    return next(err);
  }
}

async function getTrustReport(req, res, next) {
  try {
    const shipment = await Shipment.findById(req.params.id)
      .populate('commodityProfileId')
      .populate('farmerId', 'name email organization')
      .populate('transporterId', 'name email organization')
      .populate('deviceId', 'deviceId hardwareType isSimulatedDevice');

    if (!shipment) return next(new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND'));
    assertShipmentAccess(req.user, shipment);

    const [readings, envReadings, alerts, predictions, verification] = await Promise.all([
      SensorReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).lean(),
      EnvironmentalReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).lean(),
      Alert.find({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean(),
      Prediction.find({ shipmentId: shipment._id }).sort({ createdAt: -1 }).lean(),
      verifyShipmentChain(shipment._id)
    ]);

    const temps = readings.map((r) => r.temperatureC);
    const provenanceSummary = {
      verifiedSystemEvents: verification.records.filter(
        (r) => r.status === 'VALID' && r.provenance === 'VERIFIED_SYSTEM'
      ).length,
      unverifiedOrTamperedEvents: verification.records.filter((r) => r.status !== 'VALID').length,
      measuredIotReadings: readings.filter((r) => r.dataSource === 'IOT_MEASURED').length,
      simulatedIotReadings: readings.filter((r) => r.dataSource === 'IOT_SIMULATED').length,
      externalWeatherEstimates: envReadings.length,
      aiGeneratedPredictions: predictions.length
    };

    return res.json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        shipment,
        monitoringMode: shipment.monitoringMode,
        sensorAvailability: {
          hasReadings: readings.length > 0,
          readingCount: readings.length,
          minTempC: temps.length ? Math.min(...temps) : null,
          maxTempC: temps.length ? Math.max(...temps) : null,
          avgTempC: temps.length
            ? Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2))
            : null
        },
        environmentalExposureSummary: envReadings,
        alertHistory: alerts,
        predictionHistory: predictions,
        verification,
        provenanceSummary
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createShipment,
  listShipments,
  getShipment,
  updateShipment,
  updateLocation,
  getTimeline,
  getReadings,
  getEnvironment,
  refreshEnvironment,
  getShipmentPredictions,
  getShipmentRecommendations,
  getShipmentRecords,
  verifyShipmentRecords,
  getTrustReport
};
