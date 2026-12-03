// script.js - the BRAIN of the page.
// Loads prediction.json (written by daily_update.py) and fills each "Loading…" spot by its id.

// 1.5 -> "+1.5%",  -6.8 -> "-6.8%"
function formatPercent(value) {
  const sign = value > 0 ? "+" : "";   // short if/else: "+" if value > 0 else ""
  return sign + value.toFixed(1) + "%"; // toFixed(1) = 1 decimal place
}

// "2026-12-03" -> "3 Dec 2026" (always in India time, wherever the visitor is)
function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString("en-IN",
    { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

// Put every value from the JSON into its spot on the page
function showPrediction(data) {
  const prediction = document.getElementById("prediction");
  prediction.textContent = "VIX likely " + data.prediction;
  // WHY: adds the CSS class "up" (red) or "down" (green) from style.css
  prediction.classList.add(data.prediction === "UP" ? "up" : "down");

  document.getElementById("probability").textContent =
    Math.round(data.probability_up * 100) + "% chance VIX rises · " + data.strength + " signal";
  document.getElementById("date").textContent = formatDate(data.date);

  document.getElementById("vix").textContent = data.vix.toFixed(2);
  document.getElementById("vix-vs-avg").textContent = formatPercent(data.vix_vs_avg20_pct);
  document.getElementById("vix-change").textContent = formatPercent(data.vix_change_5d_pct);
  document.getElementById("nifty-change").textContent = formatPercent(data.nifty_return_5d_pct);

  // WHY textContent (not innerHTML): Gemini's text is shown as plain text, never run as code
  document.getElementById("explanation").textContent = data.explanation;

  // Show the "older explanation" note only if Gemini failed today (option A from Stage 5)
  if (!data.explanation_is_fresh && data.explanation_date) {
    const note = document.getElementById("explanation-note");
    note.textContent = "Explanation from " + formatDate(data.explanation_date) +
                       " (the AI was unavailable today).";
    note.hidden = false;
  }
  document.getElementById("updated-at").textContent = data.updated_at;
}

// If the file can't load: a friendly message instead of "Loading…" forever
function showError() {
  document.getElementById("prediction").textContent = "Prediction unavailable";
  document.getElementById("probability").textContent =
    "Could not load today's data. Please try again later.";
}

// Get prediction.json and show it. try/catch = Python's try/except
async function loadPrediction() {
  try {
    // cache "no-store" = always get the newest file, not an old saved copy
    const response = await fetch("prediction.json", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);  // e.g. 404 -> go to catch
    const data = await response.json();   // JSON text -> JS object (like a Python dict)
    showPrediction(data);
  } catch (error) {
    console.error(error);   // real error, for developers (browser console)
    showError();            // friendly message, for visitors
  }
}

loadPrediction();   // run once when the page opens
