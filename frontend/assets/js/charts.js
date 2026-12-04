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
          labels: {
            color: '#cbd5e1',
            usePointStyle: true,
            boxWidth: 8,
            font: { family: 'Plus Jakarta Sans', size: 12 }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8', font: { size: 11 } }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.06)' },
          ticks: { color: '#94a3b8', font: { size: 11 } },
          title: { display: true, text: yLabel, color: '#cbd5e1', font: { size: 11, weight: '600' } }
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
      datasets: [
        {
          label,
          data,
          backgroundColor: colors.length ? colors : '#10b981',
          borderRadius: 8,
          maxBarThickness: 44
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11 } } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.06)' }, ticks: { color: '#94a3b8', precision: 0 } }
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
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#131c24' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#cbd5e1', usePointStyle: true, padding: 14, font: { family: 'Plus Jakarta Sans', size: 12 } }
        }
      }
    }
  });
  return canvas._csChart;
}
