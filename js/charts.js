/* Chart.js wrappers that follow the CSS theme. Each chart has a text alternative in the page. */
const live = new Set();
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function destroyCharts(scope) {
  for (const c of live) if (!scope || scope.contains(c.canvas) || !c.canvas.isConnected) { c.destroy(); live.delete(c); }
}

export function attendanceChart(canvas, { labels, values, threshold, type = 'line', label = 'Attendance' }) {
  if (!window.Chart) return;
  const primary = css('--primary'), grid = css('--border'), text = css('--text-2'), low = css('--error');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chart = new window.Chart(canvas, {
    data: {
      labels,
      datasets: [
        { type, label, data: values, borderColor: primary, borderWidth: type === 'bar' ? 0 : 2, tension: .3, pointRadius: type === 'line' ? 2 : 0, pointHoverRadius: 5,
          backgroundColor: type === 'bar' ? values.map(v => (v < threshold ? low : primary)) : primary, borderRadius: 4, maxBarThickness: 34 },
        { type: 'line', label: `Requirement ${threshold}%`, data: labels.map(() => threshold), borderColor: css('--warning'), borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }
      ]
    },
    options: {
      maintainAspectRatio: false, animation: reduced ? false : { duration: 1200 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { color: text, usePointStyle: true, boxWidth: 18, boxHeight: 7, generateLabels: c => window.Chart.defaults.plugins.legend.labels.generateLabels(c).map(l => ({ ...l, pointStyle: l.datasetIndex ? 'line' : 'rectRounded' })) } },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y == null ? 'no data' : `${Math.floor(c.parsed.y * 10) / 10}%`}` } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: text, maxTicksLimit: 9 } },
        y: { min: type === 'bar' ? 0 : Math.max(0, Math.floor((Math.min(threshold, ...values.filter(v => v != null)) - 10) / 10) * 10), max: 100, grid: { color: grid }, ticks: { color: text, callback: v => `${v}%` } }
      }
    }
  });
  live.add(chart);
}
