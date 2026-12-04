export function initShipmentMap(containerId, center = [37.2, -121.8], zoom = 7) {
  const el = document.getElementById(containerId);
  if (!el) return null;
  if (typeof window.L === 'undefined') {
    el.innerHTML =
      '<div class="cs-empty">Leaflet map library unavailable offline; coordinate telemetry still shown below.</div>';
    return null;
  }
  const map = window.L.map(containerId).setView(center, zoom);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  return map;
}

export function plotRouteAndPoints(map, { origin, destination, locations = [] }) {
  if (!map || typeof window.L === 'undefined') return;
  const bounds = [];

  if (origin) {
    window.L.marker([origin.lat, origin.lng]).addTo(map).bindPopup(`Origin: ${origin.name}`);
    bounds.push([origin.lat, origin.lng]);
  }
  if (destination) {
    window.L.marker([destination.lat, destination.lng])
      .addTo(map)
      .bindPopup(`Destination: ${destination.name}`);
    bounds.push([destination.lat, destination.lng]);
  }

  if (locations.length > 0) {
    const latlngs = locations.map((l) => [l.lat, l.lng]);
    window.L.polyline(latlngs, { color: '#059669', weight: 4 }).addTo(map);
    const latest = locations[locations.length - 1];
    window.L.circleMarker([latest.lat, latest.lng], {
      radius: 8,
      color: '#0b192c',
      fillColor: '#f59e0b',
      fillOpacity: 0.9
    })
      .addTo(map)
      .bindPopup(`Latest (${latest.locationSource})`);
    bounds.push(...latlngs);
  } else if (origin && destination) {
    window.L.polyline(
      [
        [origin.lat, origin.lng],
        [destination.lat, destination.lng]
      ],
      { color: '#64748b', dashArray: '6, 6' }
    ).addTo(map);
  }

  if (bounds.length) {
    map.fitBounds(bounds, { padding: [30, 30] });
  }
}
