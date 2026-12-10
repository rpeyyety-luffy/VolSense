// Separate US chart: its range and history never change the India chart.
let usHistory = [], usZones = null, usChart = null, currentUsDays = 63;

function usDateLabel(iso, withYear) {
  const [year, month, day] = iso.split("-").map(Number);
  const options = { day: "numeric", month: "short", timeZone: "UTC" };
  if (withYear) options.year = "numeric";
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-US", options);
}

function fillUsChartTable(rows) {
  const body = document.getElementById("us-chart-table-body");
  body.textContent = "";
  rows.slice().reverse().forEach(function (row) {
    const tr = document.createElement("tr");
    [usDateLabel(row.date, true), row.vix.toFixed(2), row.avg20.toFixed(2)].forEach(function (text) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

function drawUsChart(days) {
  currentUsDays = days;
  const rows = usHistory.slice(-days);
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  if (usChart) usChart.destroy();
  usChart = new Chart(document.getElementById("us-vix-chart"), {
    type: "line",
    data: {
      labels: rows.map((row) => usDateLabel(row.date, false)),
      datasets: [
        { label: "Cboe VIX", data: rows.map((row) => row.vix),
          borderColor: color("--chart-vix"), borderWidth: 2, tension: 0.25, pointRadius: 0 },
        { label: "20-session average", data: rows.map((row) => row.avg20),
          borderColor: color("--chart-avg"), borderWidth: 2, borderDash: [5, 4],
          tension: 0.25, pointRadius: 0 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { color: color("--grey"), maxTicksLimit: 7 } },
        y: { grid: { color: color("--chart-grid") }, ticks: { color: color("--grey") },
          suggestedMin: usZones.calm_below - 1, suggestedMax: usZones.high_above + 1 },
      },
      plugins: { legend: { position: "bottom", labels: { color: color("--grey") } } },
    },
  });
  fillUsChartTable(rows);
}

function showUsChartMessage(text) {
  document.getElementById("us-chart-summary").textContent = text;
  document.querySelector("#us-chart-card .chart-box").hidden = true;
}

async function loadUsChart() {
  if (typeof Chart === "undefined") return showUsChartMessage("The chart library did not load.");
  try {
    const response = await fetch("prediction.json", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const payload = await response.json();
    if (!payload.us || !payload.us.history || !payload.us.zones) {
      return showUsChartMessage("US trend data will appear after the first US daily update.");
    }
    usHistory = payload.us.history;
    usZones = payload.us.zones;
    const current = usHistory[usHistory.length - 1].vix;
    const zone = current < usZones.calm_below ? "calm" :
      current > usZones.high_above ? "high-fear" : "normal";
    document.getElementById("us-chart-summary").textContent =
      "Cboe VIX is " + current.toFixed(2) + ", in the " + zone +
      " zone. Zones use the 25th and 75th percentiles of US history since 2015.";
    drawUsChart(currentUsDays);
  } catch (error) {
    console.error(error);
    showUsChartMessage("US VIX trend data is not available right now.");
  }
}

document.querySelectorAll(".us-range-button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".us-range-button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    if (usHistory.length) drawUsChart(Number(button.dataset.days));
  });
});
document.addEventListener("themechange", () => {
  if (usHistory.length) drawUsChart(currentUsDays);
});
loadUsChart();
