const { Alert } = require('../models/Alert');
const { SensorReading } = require('../models/SensorReading');
const { appendShipmentEvent } = require('./cryptoRecordService');

/**
 * Evaluate a newly ingested SensorReading against the shipment's CommodityProfile
 * and generate deduplicated operational alerts + secure events.
 */
async function evaluateReadingAndAlert({ shipment, profile, reading }) {
  const generatedAlerts = [];
  const { recommendedTempRange, recommendedHumidityRange, excursionThresholds } = profile;

  const recentWindowStart = new Date(
    new Date(reading.recordedAt).getTime() - excursionThresholds.maxExcursionMinutes * 60 * 1000
  );

  // Deduplicate alert types within the last 15 minutes for the same shipment
  async function createAlertOnce(type, severity, title, message, triggerValue, thresholdValue) {
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const existing = await Alert.findOne({
      shipmentId: shipment._id,
      type,
      acknowledged: false,
      createdAt: { $gte: fifteenMinAgo }
    });
    if (existing) return null;

    const alert = await Alert.create({
      shipmentId: shipment._id,
      type,
      severity,
      title,
      message,
      triggerValue,
      thresholdValue,
      dataSource: reading.dataSource
    });
    generatedAlerts.push(alert);
    return alert;
  }

  if (reading.temperatureC >= excursionThresholds.criticalTempC) {
    const alert = await createAlertOnce(
      'TEMP_EXCURSION',
      'CRITICAL',
      `Critical Temperature Excursion (${reading.temperatureC}°C)`,
      `Cargo temperature ${reading.temperatureC}°C exceeded critical threshold ${excursionThresholds.criticalTempC}°C for ${profile.name}.`,
      reading.temperatureC,
      excursionThresholds.criticalTempC
    );
    if (alert) {
      await appendShipmentEvent({
        shipmentId: shipment._id,
        eventType: 'CRITICAL_TEMP_EXCURSION',
        actorId: String(reading.deviceId),
        actorRole: 'iot_device',
        provenance: reading.dataSource,
        eventData: {
          temperatureC: reading.temperatureC,
          criticalThresholdC: excursionThresholds.criticalTempC,
          recordedAt: reading.recordedAt
        }
      });
    }
  } else if (
    reading.temperatureC >= excursionThresholds.warningTempC ||
    reading.temperatureC < recommendedTempRange.min - 1.5
  ) {
    await createAlertOnce(
      'TEMP_EXCURSION',
      'WARNING',
      `Temperature Outside Optimal Range (${reading.temperatureC}°C)`,
      `Cargo temperature ${reading.temperatureC}°C breached optimal bounds (${recommendedTempRange.min}–${recommendedTempRange.max}°C) for ${profile.name}.`,
      reading.temperatureC,
      excursionThresholds.warningTempC
    );
  }

  // Check prolonged excursion across maxExcursionMinutes window
  const windowReadings = await SensorReading.find({
    shipmentId: shipment._id,
    recordedAt: { $gte: recentWindowStart, $lte: reading.recordedAt }
  })
    .sort({ recordedAt: 1 })
    .lean();

  if (windowReadings.length >= 3) {
    const allHot = windowReadings.every((r) => r.temperatureC >= excursionThresholds.warningTempC);
    const spanMinutes =
      (new Date(windowReadings[windowReadings.length - 1].recordedAt) -
        new Date(windowReadings[0].recordedAt)) /
      60000;
    if (allHot && spanMinutes >= excursionThresholds.maxExcursionMinutes * 0.75) {
      await createAlertOnce(
        'PROLONGED_EXCURSION',
        'HIGH',
        `Prolonged Temperature Excursion (${Math.round(spanMinutes)} min)`,
        `Temperature remained >= ${excursionThresholds.warningTempC}°C across ${Math.round(
          spanMinutes
        )} minutes.`,
        reading.temperatureC,
        excursionThresholds.maxExcursionMinutes
      );
    }
  }

  if (reading.doorOpen === true) {
    const doorAlert = await createAlertOnce(
      'DOOR_OPEN',
      'WARNING',
      'Cargo Door Open Detected',
      `Door-open event recorded at ${new Date(reading.recordedAt).toISOString()}.`,
      1,
      0
    );
    if (doorAlert) {
      await appendShipmentEvent({
        shipmentId: shipment._id,
        eventType: 'DOOR_OPEN_EVENT',
        actorId: String(reading.deviceId),
        actorRole: 'iot_device',
        provenance: reading.dataSource,
        eventData: {
          doorOpen: true,
          temperatureC: reading.temperatureC,
          recordedAt: reading.recordedAt
        }
      });
    }
  }

  if (
    recommendedHumidityRange?.applicable &&
    typeof reading.humidityPct === 'number' &&
    (reading.humidityPct < recommendedHumidityRange.min - 8 ||
      reading.humidityPct > recommendedHumidityRange.max + 5)
  ) {
    await createAlertOnce(
      'HUMIDITY_DEVIATION',
      'WARNING',
      `Humidity Out of Range (${reading.humidityPct}%)`,
      `Relative humidity ${reading.humidityPct}% is outside ${recommendedHumidityRange.min}–${recommendedHumidityRange.max}% for ${profile.name}.`,
      reading.humidityPct,
      recommendedHumidityRange.min
    );
  }

  return generatedAlerts;
}

/**
 * Summarize cooling recovery & sensor connectivity status from recent readings.
 */
function summarizeMonitoringState(readings, profile, device) {
  if (!readings.length) {
    return {
      connectivity: device?.status || 'offline',
      lastReceivedAt: device?.lastSeenAt || null,
      excursionCount: 0,
      doorOpenCount: 0,
      coolingRecoveryStatus: 'NO_DATA'
    };
  }

  const { min, max } = profile.recommendedTempRange;
  const warningTemp = profile.excursionThresholds.warningTempC;
  let excursionCount = 0;
  let doorOpenCount = 0;

  for (const r of readings) {
    if (r.temperatureC >= warningTemp || r.temperatureC < min - 1.5) excursionCount += 1;
    if (r.doorOpen) doorOpenCount += 1;
  }

  const latest = readings[0];
  const ageMinutes = (Date.now() - new Date(latest.recordedAt).getTime()) / 60000;
  const connectivity = ageMinutes <= 15 ? 'online' : 'stale';

  let coolingRecoveryStatus = 'STABLE';
  if (latest.temperatureC > max + 1.5) {
    const prev = readings[1];
    coolingRecoveryStatus =
      prev && latest.temperatureC < prev.temperatureC ? 'RECOVERING' : 'EXCURSION_ACTIVE';
  } else if (excursionCount > 0) {
    coolingRecoveryStatus = 'RECOVERED';
  }

  return {
    connectivity,
    lastReceivedAt: latest.recordedAt,
    excursionCount,
    doorOpenCount,
    coolingRecoveryStatus
  };
}

module.exports = {
  evaluateReadingAndAlert,
  summarizeMonitoringState
};
