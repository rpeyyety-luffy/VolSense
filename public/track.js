// track.js - the "Track record" card: were VolSense's recent calls right?
// Reads public/track_record.json (written by track_record.py / daily_update.py). Display only.

const SHOW_LAST = 30;   // squares in the strip

function shortDay(iso) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

// One entry -> "right" / "wrong" / "pending", plus the symbol shown in its square
function status(entry) {
  if (entry.correct === null) return { cls: "pending", mark: "…", text: "waiting for the result" };
  return entry.correct ? { cls: "right", mark: "✓", text: "right" } : { cls: "wrong", mark: "✗", text: "wrong" };
}

function showTrackRecord(log) {
  const recent = log.slice(-SHOW_LAST);
  const decided = recent.filter(function (e) { return e.correct !== null; });   // filter = keep only some items
  if (decided.length === 0) return;   // nothing to show yet: card stays hidden

  const right = decided.filter(function (e) { return e.correct; }).length;
  const baseline = decided.filter(function (e) { return e.actual === "DOWN"; }).length;   // "always guess DOWN"
  const live = recent.filter(function (e) { return e.source === "live"; }).length;
  const percent = Math.round((right / decided.length) * 100);

  document.getElementById("track-score").textContent = right + " / " + decided.length + " right";
  // WHY show the baseline too: a score only means something next to "what would guessing get?"
  document.getElementById("track-summary").textContent =
    "Of the last " + decided.length + " calls with a result, " + right + " were right (" + percent + "%). " +
    "Always guessing \"VIX falls\" would have got " + baseline + " right. " +
    (live > 0 ? live + " of these are live forecasts; the rest are back-tested." : "All of these are back-tested; live forecasts are added every weekday.");

  // The strip of squares (oldest -> newest) with a hover / screen-reader description
  const strip = document.getElementById("track-strip");
  strip.textContent = "";
  recent.forEach(function (e) {
    const s = status(e);
    const cell = document.createElement("div");
    cell.className = "track-cell " + s.cls + (e.source === "backtest" ? " backtest" : "");
    cell.setAttribute("role", "listitem");
    cell.textContent = s.mark;
    const description = shortDay(e.date) + ": called " + e.prediction + " (" + Math.round(e.probability_up * 100) +
      "% chance of rise)" + (e.actual ? ", VIX went " + e.actual : "") + ", " + s.text +
      (e.source === "backtest" ? " (back-tested)" : " (live)");
    cell.title = description;                       // tooltip on hover
    cell.setAttribute("aria-label", description);   // read out by screen readers
    strip.appendChild(cell);
  });

  // Full table, newest first
  const body = document.getElementById("track-table-body");
  body.textContent = "";
  recent.slice().reverse().forEach(function (e) {
    const s = status(e);
    const tr = document.createElement("tr");
    [shortDay(e.date), e.prediction + " (" + Math.round(e.probability_up * 100) + "%)",
     e.actual || "–", s.mark + " " + s.text, e.source === "backtest" ? "Back-tested" : "Live"]
      .forEach(function (text) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      });
    body.appendChild(tr);
  });

  document.getElementById("track-card").hidden = false;
}

fetch("track_record.json", { cache: "no-store" })
  .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
  .then(showTrackRecord)
  .catch(function (error) { console.error(error); });   // no file yet: the card just stays hidden

function showUsTrackRecord(log) {
  const recent = log.slice(-SHOW_LAST);
  const decided = recent.filter(function (entry) { return entry.correct !== null; });
  if (!decided.length) return;
  const right = decided.filter(function (entry) { return entry.correct; }).length;
  const baseline = decided.filter(function (entry) { return entry.actual === "DOWN"; }).length;
  const live = recent.filter(function (entry) { return entry.source === "live"; }).length;
  const liveText = live === 1 ? "1 recent call is live." : live + " recent calls are live.";
  document.getElementById("us-track-score").textContent = right + " / " + decided.length + " right";
  document.getElementById("us-track-summary").textContent =
    right + " of " + decided.length + " decided calls right (" +
    Math.round(right / decided.length * 100) + "%); always guessing DOWN would get " +
    baseline + " right. " + liveText;
  const strip = document.getElementById("us-track-strip");
  recent.forEach(function (entry) {
    const result = status(entry), cell = document.createElement("div");
    const date = new Date(entry.date + "T12:00:00Z").toLocaleDateString("en-US",
      { day: "numeric", month: "short", timeZone: "UTC" });
    cell.className = "track-cell " + result.cls + (entry.source === "backtest" ? " backtest" : "");
    cell.textContent = result.mark;
    cell.title = date + ": " + entry.prediction + ", " + result.text;
    cell.setAttribute("role", "listitem");
    strip.appendChild(cell);
  });
  const body = document.getElementById("us-track-table-body");
  recent.slice().reverse().forEach(function (entry) {
    const result = status(entry), row = document.createElement("tr");
    const date = new Date(entry.date + "T12:00:00Z").toLocaleDateString("en-US",
      { day: "numeric", month: "short", timeZone: "UTC" });
    [date, entry.prediction + " (" + Math.round(entry.probability_up * 100) + "%)",
     entry.actual || "–", result.mark + " " + result.text,
     entry.source === "backtest" ? "Back-tested" : "Live"].forEach(function (text) {
      const cell = document.createElement("td");
      cell.textContent = text;
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
  document.getElementById("us-track-card").hidden = false;
}

fetch("us_track_record.json", { cache: "no-store" })
  .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
  .then(showUsTrackRecord)
  .catch(function (error) { console.error(error); });
