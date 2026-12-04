import { apiRequest } from './api.js';
import { getToken, getStoredUser } from './auth.js';
import {
  DEMO_USER,
  DEMO_COMMODITIES,
  DEMO_SHIPMENTS,
  DEMO_READINGS_BY_CODE,
  DEMO_ALERTS,
  DEMO_ACTIVITY,
  DEMO_FACILITIES,
  DEMO_RECORDS
} from './demo-data.js';

// Session-scoped interactive demo state when not signed into backend API
const demoState = {
  shipments: structuredClone(DEMO_SHIPMENTS),
  alerts: structuredClone(DEMO_ALERTS),
  facilities: structuredClone(DEMO_FACILITIES),
  requests: [
    {
      _id: 'req-1',
      facilityName: 'BayFront Precision Cold Hub',
      commodityName: 'Fresh Fish',
      requestedCapacityMt: 2.5,
      durationDays: 3,
      status: 'pending',
      createdAt: new Date(Date.now() - 3600000).toISOString()
    }
  ],
  recordsByCode: structuredClone(DEMO_RECORDS)
};

export function isLiveSession() {
  return Boolean(getToken());
}

export async function getActiveUser() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/auth/me');
      localStorage.setItem('cs_user', JSON.stringify(res.data.user));
      return { user: res.data.user, isDemo: false };
    } catch {
      const cached = getStoredUser();
      if (cached) return { user: cached, isDemo: false };
    }
  }
  return { user: DEMO_USER, isDemo: true };
}

export async function fetchShipments() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/shipments?limit=50');
      return { shipments: res.data || [], isDemo: false };
    } catch {
      // Fallback to demo preview if backend offline
    }
  }
  return { shipments: demoState.shipments, isDemo: true };
}

export async function fetchCommodities() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/commodities');
      return res.data || DEMO_COMMODITIES;
    } catch {
      // fallback
    }
  }
  return DEMO_COMMODITIES;
}

export async function fetchAlerts() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/alerts');
      return (res.data || []).map((a) => ({
        ...a,
        shipmentCode: a.shipmentId?.shipmentCode || 'CS-1001',
        commodityName: a.shipmentId?.commodityName || 'Commodity',
        recommendedAction: 'Inspect shipment and check cooling equipment.'
      }));
    } catch {
      // fallback
    }
  }
  return demoState.alerts;
}

export async function acknowledgeAlertItem(id) {
  if (isLiveSession()) {
    try {
      await apiRequest(`/api/alerts/${id}/acknowledge`, { method: 'PATCH' });
      return true;
    } catch {
      // fallback
    }
  }
  const found = demoState.alerts.find((a) => a._id === id);
  if (found) found.acknowledged = true;
  return true;
}

export async function fetchReadingsForShipment(shipment) {
  if (isLiveSession() && shipment?._id && !shipment._id.startsWith('ship-')) {
    try {
      const [readRes, envRes] = await Promise.all([
        apiRequest(`/api/shipments/${shipment._id}/readings`),
        apiRequest(`/api/shipments/${shipment._id}/environment`)
      ]);
      return {
        readings: readRes.data.readings || [],
        summary: readRes.data.summary,
        estimates: envRes.data.estimates || []
      };
    } catch {
      // fallback
    }
  }
  const readings = DEMO_READINGS_BY_CODE[shipment.shipmentCode] || DEMO_READINGS_BY_CODE['CS-1024'];
  const excursions = readings.filter(
    (r) => r.temperatureC > (shipment.targetTempRange?.max ?? 13)
  ).length;
  return {
    readings,
    summary: {
      connectivity: shipment.monitoringMode === 'sensorless' ? 'sensorless' : 'online',
      lastReceivedAt: readings[readings.length - 1]?.recordedAt,
      excursionCount: excursions,
      doorOpenCount: readings.filter((r) => r.doorOpen).length,
      coolingRecoveryStatus: excursions > 1 ? 'RECOVERING' : 'STABLE'
    },
    estimates:
      shipment.monitoringMode === 'sensorless'
        ? readings.map((r) => ({
            ambientTempC: r.ambientTempC || 31.2,
            estimatedCargoExposureTempC: r.temperatureC,
            trafficDelayMinutes: shipment.delayMinutes || 45,
            dataSource: 'EXTERNAL_ESTIMATE',
            recordedAt: r.recordedAt
          }))
        : []
  };
}

export async function fetchFacilities() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/storage');
      return res.data || [];
    } catch {
      // fallback
    }
  }
  return demoState.facilities;
}

export async function fetchStorageRequests() {
  if (isLiveSession()) {
    try {
      const res = await apiRequest('/api/storage/requests');
      return res.data || [];
    } catch {
      // fallback
    }
  }
  return demoState.requests;
}

export function getDemoState() {
  return demoState;
}

export function getDemoActivity() {
  return DEMO_ACTIVITY;
}

export function getDemoRecords(code) {
  return demoState.recordsByCode[code] || demoState.recordsByCode['CS-1024'];
}
