const { Shipment } = require('../models/Shipment');
const { Alert } = require('../models/Alert');
const { IoTDevice } = require('../models/IoTDevice');
const { SensorReading } = require('../models/SensorReading');
const { ColdStorageFacility } = require('../models/ColdStorageFacility');
const { AuditLog } = require('../models/AuditLog');
const { getDbStatus } = require('../config/db');
const { checkAiHealth } = require('../services/aiClient');

function buildScopeFilter(user) {
  if (user.role === 'farmer') return { farmerId: user._id };
  if (user.role === 'transporter') return { transporterId: user._id };
  return {};
}

async function getDashboardAnalytics(req, res, next) {
  try {
    const scope = buildScopeFilter(req.user);
    const shipments = await Shipment.find(scope)
      .populate('deviceId', 'deviceId status lastSeenAt isSimulatedDevice')
      .sort({ createdAt: -1 })
      .lean();

    const shipmentIds = shipments.map((s) => s._id);

    const [alerts, devicesCount, facilities, recentReadings] = await Promise.all([
      Alert.find({ shipmentId: { $in: shipmentIds } })
        .populate('shipmentId', 'shipmentCode commodityName')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      IoTDevice.countDocuments({ status: 'online' }),
      ColdStorageFacility.find().lean(),
      SensorReading.find({ shipmentId: { $in: shipmentIds } })
        .sort({ recordedAt: -1 })
        .limit(40)
        .lean()
    ]);

    const activeStatuses = ['created', 'in_transit', 'delayed', 'at_storage'];
    const activeShipments = shipments.filter((s) => activeStatuses.includes(s.status));
    const atRiskShipments = activeShipments.filter((s) =>
      ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel)
    );

    const shelfLives = shipments
      .map((s) => s.latestRemainingShelfLifeHours)
      .filter((v) => typeof v === 'number');
    const avgRemainingShelfLifeHours = shelfLives.length
      ? Number((shelfLives.reduce((a, b) => a + b, 0) / shelfLives.length).toFixed(1))
      : 0;

    const commodityDistribution = {};
    const riskDistribution = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0, UNKNOWN: 0 };
    for (const s of shipments) {
      commodityDistribution[s.commodityName] = (commodityDistribution[s.commodityName] || 0) + 1;
      const r = s.currentRiskLevel || 'UNKNOWN';
      riskDistribution[r] = (riskDistribution[r] || 0) + 1;
    }

    const totalCapacity = facilities.reduce((sum, f) => sum + (f.totalCapacityMt || 0), 0);
    const availableCapacity = facilities.reduce((sum, f) => sum + (f.availableCapacityMt || 0), 0);

    return res.json({
      success: true,
      data: {
        kpis: {
          totalShipments: shipments.length,
          activeShipments: activeShipments.length,
          completedShipments: shipments.filter((s) => s.status === 'completed').length,
          shipmentsAtRisk: atRiskShipments.length,
          avgRemainingShelfLifeHours,
          activeIotDevices: devicesCount,
          openAlerts: alerts.filter((a) => !a.acknowledged).length
        },
        commodityDistribution,
        riskDistribution,
        storageUtilization: {
          totalCapacityMt: Number(totalCapacity.toFixed(1)),
          usedCapacityMt: Number((totalCapacity - availableCapacity).toFixed(1)),
          availableCapacityMt: Number(availableCapacity.toFixed(1))
        },
        recentAlerts: alerts,
        activeShipmentLocations: activeShipments.map((s) => ({
          _id: s._id,
          shipmentCode: s.shipmentCode,
          commodityName: s.commodityName,
          status: s.status,
          monitoringMode: s.monitoringMode,
          currentRiskLevel: s.currentRiskLevel,
          latestRemainingShelfLifeHours: s.latestRemainingShelfLifeHours,
          origin: s.origin,
          destination: s.destination
        })),
        recentTemperatureSeries: recentReadings.reverse()
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function getShipmentAnalytics(req, res, next) {
  try {
    const scope = buildScopeFilter(req.user);
    const shipments = await Shipment.find(scope).lean();
    const shipmentIds = shipments.map((s) => s._id);

    const [excursionCount, totalAlerts] = await Promise.all([
      Alert.countDocuments({
        shipmentId: { $in: shipmentIds },
        type: { $in: ['TEMP_EXCURSION', 'PROLONGED_EXCURSION'] }
      }),
      Alert.countDocuments({ shipmentId: { $in: shipmentIds } })
    ]);

    const byCommodity = {};
    for (const s of shipments) {
      if (!byCommodity[s.commodityName]) {
        byCommodity[s.commodityName] = { count: 0, totalQty: 0, highRisk: 0, shelfLives: [] };
      }
      const entry = byCommodity[s.commodityName];
      entry.count += 1;
      entry.totalQty += s.quantity || 0;
      if (['HIGH', 'CRITICAL'].includes(s.currentRiskLevel)) entry.highRisk += 1;
      if (typeof s.latestRemainingShelfLifeHours === 'number') {
        entry.shelfLives.push(s.latestRemainingShelfLifeHours);
      }
    }

    const commodityStats = Object.entries(byCommodity).map(([commodity, info]) => ({
      commodity,
      shipments: info.count,
      totalQuantity: Number(info.totalQty.toFixed(1)),
      highRiskCount: info.highRisk,
      avgRemainingShelfLifeHours: info.shelfLives.length
        ? Number((info.shelfLives.reduce((a, b) => a + b, 0) / info.shelfLives.length).toFixed(1))
        : null
    }));

    return res.json({
      success: true,
      data: {
        totalShipments: shipments.length,
        activeShipments: shipments.filter((s) => s.status !== 'completed' && s.status !== 'cancelled').length,
        completedShipments: shipments.filter((s) => s.status === 'completed').length,
        temperatureExcursionCount: excursionCount,
        totalAlerts,
        commodityStats
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function exportAnalytics(req, res, next) {
  try {
    const scope = buildScopeFilter(req.user);
    const shipments = await Shipment.find(scope).sort({ createdAt: -1 }).lean();
    const format = (req.query.format || 'csv').toLowerCase();

    if (format === 'json') {
      res.setHeader('Content-Disposition', 'attachment; filename="cold-sight-shipments-report.json"');
      return res.json({ generatedAt: new Date().toISOString(), shipments });
    }

    const header = [
      'ShipmentCode',
      'Commodity',
      'Quantity',
      'Unit',
      'Origin',
      'Destination',
      'Mode',
      'Status',
      'RiskLevel',
      'RemainingShelfLifeHours'
    ].join(',');

    const escapeCsv = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const rows = shipments.map((s) =>
      [
        s.shipmentCode,
        s.commodityName,
        s.quantity,
        s.unit,
        s.origin?.name,
        s.destination?.name,
        s.monitoringMode,
        s.status,
        s.currentRiskLevel,
        s.latestRemainingShelfLifeHours ?? ''
      ]
        .map(escapeCsv)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cold-sight-shipments-report.csv"');
    return res.send([header, ...rows].join('\n'));
  } catch (err) {
    return next(err);
  }
}

async function getAuditLogs(req, res, next) {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const logs = await AuditLog.find()
      .populate('actorId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ success: true, data: logs });
  } catch (err) {
    return next(err);
  }
}

async function getSystemHealth(_req, res, next) {
  try {
    const [database, aiService] = await Promise.all([Promise.resolve(getDbStatus()), checkAiHealth()]);
    return res.json({
      success: true,
      data: {
        backend: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
        database,
        aiService,
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardAnalytics,
  getShipmentAnalytics,
  exportAnalytics,
  getAuditLogs,
  getSystemHealth
};
