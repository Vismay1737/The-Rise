const { SensorReading } = require('../models/SensorReading');
const { EnvironmentalReading } = require('../models/EnvironmentalReading');
const { ShipmentLocation } = require('../models/ShipmentLocation');
const { IoTDevice } = require('../models/IoTDevice');

/**
 * Evaluate telemetry integrity, communication freshness, spikes, gaps, and GPS health.
 */
async function analyzeShipmentDataQuality(shipment) {
  const [device, readings, envReadings, latestLoc] = await Promise.all([
    shipment.deviceId ? IoTDevice.findById(shipment.deviceId).lean() : null,
    SensorReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).limit(300).lean(),
    EnvironmentalReading.find({ shipmentId: shipment._id }).sort({ recordedAt: 1 }).limit(100).lean(),
    ShipmentLocation.findOne({ shipmentId: shipment._id }).sort({ recordedAt: -1 }).lean()
  ]);

  const nowMs = Date.now();
  let score = 100;
  const issues = [];
  let staleTelemetry = false;
  let sensorOffline = false;
  let gpsDisconnected = false;
  let hasSpikes = false;
  let hasInvalidValues = false;
  let latestAgeMinutes = null;

  if (shipment.monitoringMode === 'sensorless') {
    score -= 22;
    issues.push('Sensorless mode active (ambient weather estimates only; no direct cargo probe).');
    if (!envReadings.length) {
      score -= 20;
      issues.push('Missing external weather exposure records.');
    } else {
      latestAgeMinutes = Number(((nowMs - new Date(envReadings[envReadings.length - 1].recordedAt).getTime()) / 60000).toFixed(1));
      if (latestAgeMinutes > 60) {
        staleTelemetry = true;
        score -= 15;
        issues.push(`Weather estimate is ${latestAgeMinutes} min old.`);
      }
    }
  } else {
    if (!device || device.status === 'offline') {
      sensorOffline = true;
      score -= 35;
      issues.push(device ? `IoT sensor ${device.deviceId} is offline / communication timeout.` : 'No active IoT sensor assigned.');
    }

    if (!readings.length) {
      score -= 45;
      issues.push('No IoT sensor readings available yet.');
    } else {
      if (readings.length < 3) {
        score -= 12;
        issues.push(`Limited sensor history (${readings.length} readings).`);
      }

      for (const r of readings) {
        if (r.temperatureC < -30 || r.temperatureC > 60) hasInvalidValues = true;
        if (r.humidityPct != null && (r.humidityPct < 5 || r.humidityPct > 100)) hasInvalidValues = true;
      }
      if (hasInvalidValues) {
        score -= 30;
        issues.push('Invalid/out-of-range temperature or humidity detected (possible probe fault).');
      }

      let maxGapMin = 0;
      for (let i = 0; i < readings.length - 1; i += 1) {
        const gapMin = Math.max(
          0,
          (new Date(readings[i + 1].recordedAt).getTime() - new Date(readings[i].recordedAt).getTime()) / 60000
        );
        if (gapMin > maxGapMin) maxGapMin = gapMin;
        if (gapMin <= 5 && Math.abs(readings[i + 1].temperatureC - readings[i].temperatureC) >= 8) {
          hasSpikes = true;
        }
      }
      if (hasSpikes) {
        score -= 18;
        issues.push('Abrupt temperature spike (>= 8°C within 5 min) detected.');
      }
      if (maxGapMin >= 45) {
        score -= 12;
        issues.push(`Telemetry gap detected (${Math.round(maxGapMin)} min missing interval).`);
      }

      const lastTs = new Date(readings[readings.length - 1].recordedAt).getTime();
      latestAgeMinutes = Number((Math.max(0, nowMs - lastTs) / 60000).toFixed(1));
      if (latestAgeMinutes > 30) {
        staleTelemetry = true;
        score -= 25;
        issues.push(`Stale sensor reading (${latestAgeMinutes} min old; not live).`);
      }
    }
  }

  if (!latestLoc) {
    gpsDisconnected = true;
    score -= 10;
    issues.push('No GPS coordinates recorded; falling back to route origin.');
  } else {
    const gpsAgeMin = Math.max(0, (nowMs - new Date(latestLoc.recordedAt).getTime()) / 60000);
    if (gpsAgeMin > 45) {
      gpsDisconnected = true;
      score -= 10;
      issues.push(`GPS fix stale (${Math.round(gpsAgeMin)} min old; possible GPS signal loss).`);
    }
  }

  score = Math.max(0, Math.min(100, Number(score.toFixed(1))));
  const grade =
    score >= 80 && !sensorOffline && !staleTelemetry && !hasInvalidValues
      ? 'HIGH'
      : score >= 50
        ? 'DEGRADED'
        : 'POOR';

  const recommendManualInspection =
    grade === 'POOR' || sensorOffline || staleTelemetry || hasInvalidValues || hasSpikes;

  const dataFreshness =
    staleTelemetry || sensorOffline
      ? `STALE (${latestAgeMinutes ?? '—'}m ago)`
      : latestAgeMinutes !== null
        ? latestAgeMinutes <= 5
          ? 'LIVE (<5m)'
          : `RECENT (${Math.round(latestAgeMinutes)}m ago)`
        : 'NO_LIVE_FEED';

  return {
    score,
    grade,
    issues,
    staleTelemetry,
    sensorOffline,
    gpsDisconnected,
    hasSpikes,
    hasInvalidValues,
    latestReadingAgeMinutes: latestAgeMinutes,
    dataFreshness,
    recommendManualInspection,
    deviceStatus: device?.status || 'unassigned',
    deviceId: device?.deviceId || null,
    sampleCount: shipment.monitoringMode === 'iot' ? readings.length : envReadings.length
  };
}

module.exports = {
  analyzeShipmentDataQuality
};
