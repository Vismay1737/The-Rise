export function renderLineChart(canvas, { labels, datasets, yLabel = 'Value' }) {
  if (!canvas || typeof window.Chart === 'undefined') return null;
  if (canvas._csChart) canvas._csChart.destroy();
  canvas._csChart = new window.Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: '#9AAEAA', usePointStyle: true, boxWidth: 8, font: { family: 'Inter', size: 11 } }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9AAEAA', font: { size: 11 } } },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.06)' },
          ticks: { color: '#9AAEAA', font: { size: 11 } },
          title: { display: true, text: yLabel, color: '#9AAEAA', font: { size: 11, weight: '600' } }
        }
      }
    }
  });
  return canvas._csChart;
}

export function renderBarChart(canvas, { labels, data, label = 'Count', colors = [] }) {
  if (!canvas || typeof window.Chart === 'undefined') return null;
  if (canvas._csChart) canvas._csChart.destroy();
  canvas._csChart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label, data, backgroundColor: colors.length ? colors : '#20D6B0', borderRadius: 6, maxBarThickness: 42 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9AAEAA', font: { size: 11 } } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.06)' }, ticks: { color: '#9AAEAA', precision: 0 } }
      }
    }
  });
  return canvas._csChart;
}

export function renderDoughnutChart(canvas, { labels, data, colors }) {
  if (!canvas || typeof window.Chart === 'undefined') return null;
  if (canvas._csChart) canvas._csChart.destroy();
  canvas._csChart = new window.Chart(canvas, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#1D2B2E' }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      plugins: {
        legend: { position: 'bottom', labels: { color: '#9AAEAA', usePointStyle: true, padding: 12, font: { family: 'Inter', size: 11 } } }
      }
    }
  });
  return canvas._csChart;
}
