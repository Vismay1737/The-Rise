import * as maplibregl from '../../node_modules/maplibre-gl/dist/maplibre-gl.mjs';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

window.maplibregl = maplibregl;

function whenStyleReady(map, fn) {
  if (!map) return;
  const gen = map._csOverlayGen || 0;
  const run = () => {
    if ((map._csOverlayGen || 0) !== gen) return;
    fn();
  };
  if (map._csStyleLoaded || (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded())) {
    run();
  } else {
    map.once('load', () => {
      map._csStyleLoaded = true;
      run();
    });
  }
}

export function initShipmentMap(containerId, center = [13.12, 74.88], zoom = 8) {
  const el = document.getElementById(containerId);
  if (!el) return null;

  try {
    const map = new maplibregl.Map({
      container: containerId,
      style: OPENFREEMAP_LIBERTY_STYLE,
      center: [center[1], center[0]],
      zoom,
      attributionControl: true
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    map._csMarkers = [];
    map._csLayerIds = [];
    map._csSourceIds = [];
    map._csSeq = 0;
    map._csOverlayGen = 0;
    map.once('load', () => {
      map._csStyleLoaded = true;
    });
    map.on('error', (e) => {
      console.warn('[MapLibre]', e?.error?.message || e);
    });

    return map;
  } catch (err) {
    el.innerHTML = `<div class="cs-empty">MapLibre GL unavailable (${err.message}); route coordinates are displayed in shipment cards.</div>`;
    return null;
  }
}

export function clearMapOverlays(map) {
  if (!map) return;
  map._csOverlayGen = (map._csOverlayGen || 0) + 1;

  for (const m of map._csMarkers || []) {
    m.remove();
  }
  map._csMarkers = [];

  for (const lid of map._csLayerIds || []) {
    if (map.getLayer(lid)) map.removeLayer(lid);
  }
  for (const sid of map._csSourceIds || []) {
    if (map.getSource(sid)) map.removeSource(sid);
  }
  map._csLayerIds = [];
  map._csSourceIds = [];
}

export function addMapMarker(map, lat, lng, { color = '#20D6B0', radius = 6, border = '#101719', popupHtml = '' } = {}) {
  if (!map) return null;

  const dot = document.createElement('div');
  const size = Math.max(8, Math.round(radius * 2));
  dot.style.width = `${size}px`;
  dot.style.height = `${size}px`;
  dot.style.borderRadius = '50%';
  dot.style.background = color;
  dot.style.border = `2px solid ${border}`;
  dot.style.boxShadow = '0 0 0 2px rgba(16,23,25,0.45)';
  dot.style.cursor = popupHtml ? 'pointer' : 'default';

  const marker = new maplibregl.Marker({ element: dot }).setLngLat([lng, lat]);
  if (popupHtml) {
    marker.setPopup(new maplibregl.Popup({ offset: 10 }).setHTML(popupHtml));
  }
  marker.addTo(map);
  map._csMarkers = map._csMarkers || [];
  map._csMarkers.push(marker);
  return marker;
}

export function addMapPolyline(map, latLngPairs, { color = '#20D6B0', width = 3, dashed = false } = {}) {
  if (!map || !Array.isArray(latLngPairs) || latLngPairs.length < 2) return;
  const coords = latLngPairs.map(([lat, lng]) => [lng, lat]);
  const id = `cs-line-${++map._csSeq}`;

  whenStyleReady(map, () => {
    if (map.getSource(id)) return;
    map.addSource(id, {
      type: 'geojson',
      data: {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords }
      }
    });
    const paint = {
      'line-color': color,
      'line-width': width,
      'line-opacity': 0.92
    };
    if (dashed) paint['line-dasharray'] = [2, 2];

    map.addLayer({
      id,
      type: 'line',
      source: id,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint
    });
    map._csSourceIds.push(id);
    map._csLayerIds.push(id);
  });
}

export function fitMapBounds(map, latLngPairs, padding = 32) {
  if (!map || !latLngPairs?.length) return;
  const bounds = new maplibregl.LngLatBounds();
  for (const [lat, lng] of latLngPairs) {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      bounds.extend([lng, lat]);
    }
  }
  if (!bounds.isEmpty()) {
    map.fitBounds(bounds, { padding, maxZoom: 12, duration: 350 });
  }
}

export function plotRouteAndPoints(map, { origin, destination, locations = [], color = '#20D6B0', clear = false } = {}) {
  if (!map) return [];
  if (clear) clearMapOverlays(map);

  const bounds = [];

  if (origin) {
    addMapMarker(map, origin.lat, origin.lng, {
      color: '#65D99A',
      radius: 6,
      popupHtml: `<b>Origin:</b> ${origin.name || 'Origin'}`
    });
    bounds.push([origin.lat, origin.lng]);
  }
  if (destination) {
    addMapMarker(map, destination.lat, destination.lng, {
      color: '#20D6B0',
      radius: 6,
      border: '#F4F7F6',
      popupHtml: `<b>Destination:</b> ${destination.name || 'Destination'}`
    });
    bounds.push([destination.lat, destination.lng]);
  }

  if (locations.length > 0) {
    const latlngs = locations.map((l) => [l.lat, l.lng]);
    addMapPolyline(map, latlngs, { color, width: 3.5 });
    const latest = locations[locations.length - 1];
    addMapMarker(map, latest.lat, latest.lng, {
      color: '#FFB547',
      radius: 7,
      border: '#101719',
      popupHtml: '<b>Current Location</b>'
    });
    bounds.push(...latlngs);
  } else if (origin && destination) {
    addMapPolyline(map, [[origin.lat, origin.lng], [destination.lat, destination.lng]], {
      color,
      width: 3,
      dashed: true
    });
  }

  if (bounds.length) fitMapBounds(map, bounds, 30);
  return bounds;
}
