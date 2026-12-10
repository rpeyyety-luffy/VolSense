// vix-chart.js - the "India VIX trend" chart (display only, no AI here).
// Reads "history" + "zones" from prediction.json (made by daily_update.py) and draws it with Chart.js.
// Separate file on purpose: if the chart fails, the prediction, 3D wave and chat still work.

// Colours come from style.css (--chart-vix etc.), so they change with light / dark mode.
// Blue VIX line + grey dashed average: checked with a colour-blind safety script in both modes.
let VIX_COLOR, AVG_COLOR, ZONE_FILL, GRID_COLOR, TEXT_GREY, TEXT_DARK, HALO, CROSSHAIR, TOOLTIP_BG, TOOLTIP_TEXT;
function readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (name) => css.getPropertyValue(name).trim();   // e.g. get("--chart-vix") -> "#257de0"
  VIX_COLOR = get("--chart-vix");
  AVG_COLOR = get("--chart-avg");
  ZONE_FILL = get("--chart-zone");
  GRID_COLOR = get("--chart-grid");
  TEXT_GREY = get("--grey");
  TEXT_DARK = get("--text");
  HALO = get("--card");          // outline around labels = the card colour
  CROSSHAIR = get("--chart-crosshair");
  TOOLTIP_BG = get("--inverse-bg");
  TOOLTIP_TEXT = get("--inverse-text");
}
readColors();
const isPhone = window.innerWidth < 600;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let allHistory = [];   // every day from prediction.json
let zones = null;      // {calm_below, high_above}
let chart = null;      // the Chart.js object, so we can redraw it for 1M / 3M / 6M
let currentDays = 63;  // the range on screen (so a theme switch can redraw the same range)
if (typeof Chart !== "undefined") Chart.defaults.font.family = "Inter, -apple-system, Segoe UI, Roboto, Arial, sans-serif";

// "2026-12-03" -> "3 Dec" (axis) or "3 Dec 2026" (tooltip, table)
function formatDay(iso, withYear) {
  const options = { day: "numeric", month: "short", timeZone: "Asia/Kolkata" };
  if (withYear) options.year = "numeric";
  return new Date(iso).toLocaleDateString("en-IN", options);
}

function zoneName(vix) {
  if (vix < zones.calm_below) return "calm";
  if (vix > zones.high_above) return "high-fear";
  return "normal";
}

// One plain sentence so anyone understands the chart without reading it
function writeSummary(data) {
  document.getElementById("chart-summary").classList.remove("skeleton");   // stop the loading shimmer
  const vsAvg = data.vix_vs_avg20_pct, week = data.vix_change_5d_pct;
  document.getElementById("chart-summary").textContent =
    "India VIX is " + data.vix.toFixed(2) + ", in the " + zoneName(data.vix) + " zone. " +
    "It is " + Math.abs(vsAvg).toFixed(1) + "% " + (vsAvg >= 0 ? "above" : "below") +
    " its 20-day average and " + (week >= 0 ? "rose " : "fell ") + Math.abs(week).toFixed(1) +
    "% over the last 5 trading days.";
}

// Pixel positions of the two zone limits, kept inside the chart area
function zonePixels(c) {
  const { chartArea: area, scales: { y } } = c;
  const clamp = (px) => Math.min(Math.max(px, area.top), area.bottom);
  return { highY: clamp(y.getPixelForValue(zones.high_above)), calmY: clamp(y.getPixelForValue(zones.calm_below)) };
}

// Plugin 1: shaded Calm / High-fear bands BEHIND the lines, their names ON TOP of the lines
const zonesPlugin = {
  id: "zones",
  beforeDatasetsDraw(c) {
    const { ctx, chartArea: area } = c;
    const { highY, calmY } = zonePixels(c);
    ctx.save();
    ctx.fillStyle = ZONE_FILL;
    ctx.fillRect(area.left, area.top, area.width, highY - area.top);       // high-fear band (top)
    ctx.fillRect(area.left, calmY, area.width, area.bottom - calmY);       // calm band (bottom)
    ctx.restore();
  },
  afterDatasetsDraw(c) {
    const { ctx, chartArea: area } = c;
    const { highY, calmY } = zonePixels(c);
    ctx.save();
    ctx.font = "11px Inter, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.textAlign = "left";      // names on the LEFT, so they never hit the "Today" label
    ctx.lineWidth = 3;
    ctx.strokeStyle = HALO;      // WHY: outline in the card colour keeps names readable where a line crosses them
    ctx.fillStyle = TEXT_GREY;
    const write = (text, x, yPos) => { ctx.strokeText(text, x, yPos); ctx.fillText(text, x, yPos); };
    if (highY - area.top > 16) write("High fear (above " + zones.high_above + ")", area.left + 6, area.top + 14);
    if (area.bottom - calmY > 16) write("Calm (below " + zones.calm_below + ")", area.left + 6, area.bottom - 6);
    if (calmY - highY > 16) write("Normal", area.left + 6, (highY + calmY) / 2 + 4);
    ctx.restore();
  },
};

// Plugin 2 (runs AFTER the lines): "Today 15.31" label + a vertical line where you hover
const markersPlugin = {
  id: "markers",
  afterDatasetsDraw(c) {
    const { ctx, chartArea: area } = c;
    const points = c.getDatasetMeta(0).data;          // the VIX line's points on screen
    const last = points[points.length - 1];
    ctx.save();
    const active = c.tooltip.getActiveElements();     // which day the mouse/finger is on
    if (active.length) {
      ctx.strokeStyle = CROSSHAIR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(active[0].element.x, area.top);
      ctx.lineTo(active[0].element.x, area.bottom);
      ctx.stroke();
    }
    if (last) {
      const label = "Today " + c.data.datasets[0].data[points.length - 1].toFixed(2);
      ctx.font = "600 12px Inter, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.lineWidth = 4;
      ctx.strokeStyle = HALO;                         // outline keeps text readable over lines
      ctx.strokeText(label, last.x - 8, last.y - 10);
      ctx.fillStyle = TEXT_DARK;
      ctx.fillText(label, last.x - 8, last.y - 10);
    }
    ctx.restore();
  },
};

// Accessible table version of the same numbers (newest first)
function fillTable(rows) {
  const body = document.getElementById("chart-table-body");
  body.textContent = "";   // clear old rows
  rows.slice().reverse().forEach((r) => {   // (r) => ... is a short way to write a function
    const tr = document.createElement("tr");
    [formatDay(r.date, true), r.vix.toFixed(2), r.avg20.toFixed(2)].forEach((text) => {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

// Draw (or redraw) the chart for the last `days` trading days
function drawChart(days) {
  currentDays = days;
  const rows = allHistory.slice(-days);   // slice(-63) = the last 63 items, like Python's [-63:]
  const vixValues = rows.map((r) => r.vix);   // map = Python's [r["vix"] for r in rows]
  const config = {
    type: "line",
    data: {
      labels: rows.map((r) => formatDay(r.date, false)),
      datasets: [
        { label: "India VIX", data: vixValues, borderColor: VIX_COLOR, backgroundColor: VIX_COLOR,
          borderWidth: 2, tension: 0.25, pointHoverRadius: 5,
          // only the LAST point (today) gets a visible dot
          pointRadius: vixValues.map((v, i) => (i === vixValues.length - 1 ? 5 : 0)),
          pointBorderColor: HALO, pointBorderWidth: 2 },
        { label: "20-day average", data: rows.map((r) => r.avg20), borderColor: AVG_COLOR,
          backgroundColor: AVG_COLOR, borderWidth: 2, borderDash: [5, 4], tension: 0.25,
          pointRadius: 0, pointHoverRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,          // fill the .chart-box height from style.css
      animation: reduceMotion ? false : { duration: 400 },
      interaction: { mode: "index", intersect: false },   // hover anywhere -> nearest day
      layout: { padding: { top: 8 } },
      scales: {
        x: { grid: { display: false }, ticks: { color: TEXT_GREY, maxTicksLimit: isPhone ? 4 : 7, maxRotation: 0 } },
        y: { grid: { color: GRID_COLOR }, border: { display: false }, ticks: { color: TEXT_GREY, maxTicksLimit: 5 },
             suggestedMin: zones.calm_below - 1, suggestedMax: zones.high_above + 1 },  // zones always visible
      },
      plugins: {
        legend: { position: "bottom", align: "start",
                  // a short coloured bar per line (blue = VIX, grey = average)
                  labels: { color: TEXT_GREY, boxWidth: 24, boxHeight: 3 } },
        tooltip: {
          backgroundColor: TOOLTIP_BG, titleColor: TOOLTIP_TEXT, bodyColor: TOOLTIP_TEXT, padding: 10,
          callbacks: {
            title: (items) => formatDay(rows[items[0].dataIndex].date, true),
            label: (item) => " " + item.dataset.label + ": " + item.parsed.y.toFixed(2),
          },
        },
      },
    },
    plugins: [zonesPlugin, markersPlugin],
  };
  if (chart) chart.destroy();   // remove the old chart before drawing the new range
  chart = new Chart(document.getElementById("vix-chart"), config);
  fillTable(rows);
}

// 1M / 3M / 6M buttons
document.querySelectorAll("#india-chart-card .range-buttons button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("#india-chart-card .range-buttons button").forEach((b) => b.classList.remove("active"));
    button.classList.add("active");
    if (allHistory.length) drawChart(Number(button.dataset.days));   // data-days="63" -> 63
  });
});

function showChartMessage(text) {
  document.getElementById("chart-summary").classList.remove("skeleton");
  document.getElementById("chart-summary").textContent = text;
  document.querySelector(".chart-box").hidden = true;
}

async function loadChart() {
  if (typeof Chart === "undefined") return showChartMessage("The chart could not load. Please refresh the page.");
  try {
    const response = await fetch("prediction.json", { cache: "no-store" });
    const data = await response.json();
    if (!data.history || !data.zones) return showChartMessage("Trend data will appear after the next daily update.");
    allHistory = data.history;
    zones = data.zones;
    writeSummary(data);
    drawChart(63);   // start with 3 months
  } catch (error) {
    console.error(error);
    showChartMessage("Trend data is not available right now.");
  }
}

// Light / dark switch (script.js sends "themechange"): re-read the colours and redraw
document.addEventListener("themechange", () => {
  readColors();
  if (allHistory.length) drawChart(currentDays);
});

loadChart();
