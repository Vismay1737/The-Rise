const env = require('../config/env');

/**
 * Retrieve external weather at (lat, lng) for sensorless estimation.
 * External ambient weather is NEVER equal to internal cargo temperature.
 */
async function fetchExternalWeather(lat, lng) {
  const url = `${env.weatherApiBaseUrl}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(
    lng
  )}&current=temperature_2m,relative_humidity_2m,weather_code`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) throw new Error(`Weather API HTTP ${res.status}`);
    const payload = await res.json();
    const current = payload?.current;
    if (typeof current?.temperature_2m !== 'number') {
      throw new Error('Malformed weather API payload');
    }
    return {
      ambientTempC: Number(current.temperature_2m.toFixed(1)),
      ambientHumidityPct:
        typeof current.relative_humidity_2m === 'number'
          ? Number(current.relative_humidity_2m.toFixed(1))
          : 65,
      weatherCondition: `WMO Code ${current.weather_code ?? 'N/A'}`,
      dataSource: 'EXTERNAL_ESTIMATE',
      providerName: 'Open-Meteo'
    };
  } catch (err) {
    if (!env.weatherFallbackMode) {
      throw err;
    }
    // Deterministic latitude/time-based fallback clearly marked SIMULATED_FALLBACK
    const absLat = Math.abs(Number(lat) || 20);
    const baseAmbient = Math.max(12, Math.min(38, 34 - absLat * 0.25));
    const hourOffset = Math.sin((new Date().getUTCHours() / 24) * Math.PI * 2) * 3.5;
    return {
      ambientTempC: Number((baseAmbient + hourOffset).toFixed(1)),
      ambientHumidityPct: 68,
      weatherCondition: 'Simulated Fallback Weather (API unreachable)',
      dataSource: 'SIMULATED_FALLBACK',
      providerName: 'COLD-SIGHT-FALLBACK'
    };
  }
}

/**
 * Estimate internal cargo exposure temperature from ambient weather and target storage temp.
 * Clearly labelled as an estimate, not a measurement.
 */
function estimateCargoExposureTemp(ambientTempC, targetTempC, delayMinutes = 0, coolingUnitType = 'Refrigerated Truck') {
  const insulationFactor = coolingUnitType.toLowerCase().includes('insulated') ? 0.45 : 0.22;
  const delayPenalty = Math.min(4.0, (delayMinutes / 60) * 0.6);
  const delta = Math.max(0, ambientTempC - targetTempC);
  return Number((targetTempC + delta * insulationFactor + delayPenalty).toFixed(2));
}

module.exports = {
  fetchExternalWeather,
  estimateCargoExposureTemp
};
