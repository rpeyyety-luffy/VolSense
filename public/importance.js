// importance.js - "What the model looks at most": a bar chart of the Random Forest's feature importance.
// Reads "feature_importance" from prediction.json (written by model.py). Uses Chart.js. Display only.

// Model column names -> words a visitor understands
const SIGNAL_NAMES = {
  nifty_volatility_20d: "Nifty volatility (20 days)",
  nifty_return_5d: "Nifty change (5 days)",
  nifty_range: "Nifty daily range",
  vix_change_5d: "VIX change (5 days)",
  nifty_return_1d: "Nifty change (1 day)",
  vix_vs_avg20: "VIX vs 20-day average",
  vix_change_1d: "VIX change (1 day)",
};

let importanceChart = null, importanceData = null;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// Draw the "%" value at the end of each bar (a direct label, so no legend is needed)
const valueLabels = {
  id: "valueLabels",
  afterDatasetsDraw(c) {
    const ctx = c.ctx;
    ctx.save();
    ctx.fillStyle = cssVar("--text");
    ctx.font = "600 12px Inter, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.textBaseline = "middle";
    c.getDatasetMeta(0).data.forEach(function (bar, i) {
      ctx.fillText(c.data.datasets[0].data[i].toFixed(1) + "%", bar.x + 6, bar.y);
    });
    ctx.restore();
  },
};

function drawImportance() {
  // Sort biggest first. Object.entries turns {a: 1, b: 2} into [["a", 1], ["b", 2]]
  const rows = Object.entries(importanceData).sort(function (a, b) { return b[1] - a[1]; });
  if (importanceChart) importanceChart.destroy();
  importanceChart = new Chart(document.getElementById("importance-chart"), {
    type: "bar",
    data: {
      labels: rows.map(function (r) { return SIGNAL_NAMES[r[0]] || r[0]; }),
      datasets: [{
        label: "Importance",
        data: rows.map(function (r) { return r[1] * 100; }),   // 0.207 -> 20.7 (%)
        backgroundColor: cssVar("--chart-vix"),
        borderRadius: 4,          // softly rounded bar ends
        barThickness: 16,
      }],
    },
    options: {
      indexAxis: "y",             // horizontal bars: long signal names stay readable
      responsive: true,
      maintainAspectRatio: false,
      animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 },
      layout: { padding: { right: 44 } },   // room for the "%" labels
      scales: {
        x: { display: false, beginAtZero: true },
        y: { grid: { display: false }, border: { display: false },
             ticks: { color: cssVar("--grey"), font: { family: "Inter, -apple-system, Segoe UI, Roboto, Arial, sans-serif" } } },
      },
      plugins: {
        legend: { display: false },   // one series: the card title already names it
        tooltip: {
          backgroundColor: cssVar("--inverse-bg"), titleColor: cssVar("--inverse-text"), bodyColor: cssVar("--inverse-text"),
          callbacks: { label: function (item) { return " " + item.parsed.x.toFixed(1) + "% of the model's decisions"; } },
        },
      },
    },
    plugins: [valueLabels],
  });
}

if (typeof Chart !== "undefined") {
  fetch("prediction.json", { cache: "no-store" })
    .then(function (response) { return response.json(); })
    .then(function (data) {
      if (!data.feature_importance) return;   // older file: stays hidden
      importanceData = data.feature_importance;
      document.getElementById("importance-block").hidden = false;
      drawImportance();
    })
    .catch(function (error) { console.error(error); });

  // Light / dark switch: redraw in the new colours
  document.addEventListener("themechange", function () { if (importanceData) drawImportance(); });
}
