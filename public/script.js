// script.js - the BRAIN of the page.
// Loads prediction.json (written by daily_update.py) and fills each placeholder by its id.

// 1.5 -> "+1.5%",  -6.8 -> "-6.8%"
function formatPercent(value) {
  const sign = value > 0 ? "+" : "";   // short if/else: "+" if value > 0 else ""
  return sign + value.toFixed(1) + "%"; // toFixed(1) = 1 decimal place
}

// Arrow + percent: -6.5 -> "↓ -6.5%". The arrow makes the direction visible at a glance
function arrowPercent(value) {
  const arrow = value > 0 ? "↑ " : value < 0 ? "↓ " : "";
  return arrow + formatPercent(value);
}

// "2026-12-03" -> "3 Dec 2026" (always in India time, wherever the visitor is)
function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString("en-IN",
    { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

// "2026-12-03 17:43 IST" -> "3 Dec, 5:43 PM IST"
function formatUpdated(updatedAt) {
  const [day, time] = updatedAt.split(" ");   // split by spaces -> ["2026-12-03", "17:43", "IST"]
  const [hour, minute] = time.split(":").map(Number);
  const hour12 = hour % 12 || 12;             // 17 -> 5, 0 -> 12
  const ampm = hour < 12 ? "AM" : "PM";
  const date = new Date(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return date + ", " + hour12 + ":" + String(minute).padStart(2, "0") + " " + ampm + " IST";
}

// Remove the grey shimmer from the prediction card, number tiles and explanation
function stopLoading() {
  document.querySelectorAll(".prediction-card .skeleton, .stats .skeleton, #explanation")
    .forEach(function (el) { el.classList.remove("skeleton"); });
}

// Put every value from the JSON into its spot on the page
function showPrediction(data) {
  stopLoading();
  const isUp = data.prediction === "UP";
  const prediction = document.getElementById("prediction");
  prediction.textContent = (isUp ? "↑ " : "↓ ") + "VIX likely " + data.prediction;
  // WHY: adds the CSS class "up" (red) or "down" (green) from style.css
  prediction.classList.add(isUp ? "up" : "down");

  // Strength badge: "weak" -> "Weak signal", styled by its class (weak / moderate / strong)
  const badge = document.getElementById("strength-badge");
  badge.textContent = data.strength.charAt(0).toUpperCase() + data.strength.slice(1) + " signal";
  badge.classList.add(data.strength);

  // Probability text + bar: the bar is filled to the same percent
  const percent = Math.round(data.probability_up * 100);
  document.getElementById("probability").textContent = percent + "% chance VIX rises";
  document.getElementById("prob-fill").style.width = percent + "%";
  document.getElementById("prob-bar").setAttribute("aria-label", percent + "% chance VIX rises");
  document.getElementById("date").textContent = formatDate(data.date);

  document.getElementById("vix").textContent = data.vix.toFixed(2);
  document.getElementById("vix-vs-avg").textContent = arrowPercent(data.vix_vs_avg20_pct);
  document.getElementById("vix-change").textContent = arrowPercent(data.vix_change_5d_pct);
  document.getElementById("nifty-change").textContent = arrowPercent(data.nifty_return_5d_pct);

  // WHY textContent (not innerHTML): Gemini's text is shown as plain text, never run as code
  document.getElementById("explanation").textContent = data.explanation;

  // Show the "older explanation" note only if Gemini failed today (option A from Stage 5)
  if (!data.explanation_is_fresh && data.explanation_date) {
    const note = document.getElementById("explanation-note");
    note.textContent = "Explanation from " + formatDate(data.explanation_date) +
                       " (the AI was unavailable today).";
    note.hidden = false;
  }

  const updated = formatUpdated(data.updated_at);
  document.getElementById("live-text").textContent = "Live · Updated " + updated;
  document.getElementById("updated-at").textContent = updated;
}

function formatUsDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-US",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function showUsError() {
  document.getElementById("us-prediction").textContent = "US forecast unavailable";
  document.getElementById("us-explanation").textContent =
    "The US market forecast is not available right now. Please try again later.";
  document.getElementById("us-model-summary").textContent = "US model evaluation is unavailable.";
}

function showUsPrediction(data) {
  if (!data) return showUsError();
  const isUp = data.prediction === "UP";
  const prediction = document.getElementById("us-prediction");
  prediction.textContent = (isUp ? "↑ " : "↓ ") + "Cboe VIX likely " + data.prediction;
  prediction.classList.add(isUp ? "up" : "down");
  const badge = document.getElementById("us-strength-badge");
  badge.textContent = data.strength.charAt(0).toUpperCase() + data.strength.slice(1) + " signal";
  badge.classList.add(data.strength);
  const percent = Math.round(data.probability_up * 100);
  document.getElementById("us-probability").textContent = percent + "% chance VIX rises";
  document.getElementById("us-prob-fill").style.width = percent + "%";
  document.getElementById("us-prob-bar").setAttribute("aria-label", percent + "% chance US VIX rises");
  document.getElementById("us-date").textContent = formatUsDate(data.date);
  document.getElementById("us-vix").textContent = data.vix.toFixed(2);
  document.getElementById("us-vix-vs-avg").textContent = arrowPercent(data.vix_vs_avg20_pct);
  document.getElementById("us-vix-change").textContent = arrowPercent(data.vix_change_5d_pct);
  document.getElementById("us-sp500-change").textContent = arrowPercent(data.sp500_return_5d_pct);
  document.getElementById("us-explanation").textContent = data.explanation;
  if (!data.explanation_is_fresh && data.explanation_date) {
    const note = document.getElementById("us-explanation-note");
    note.textContent = "Explanation from " + formatUsDate(data.explanation_date) +
                       " (the AI was unavailable today).";
    note.hidden = false;
  }
  const metrics = data.test_metrics;
  let summary = data.model + " · Holdout accuracy " + (metrics.accuracy * 100).toFixed(1) +
    "% vs " + (metrics.baseline_accuracy * 100).toFixed(1) + "% baseline · AUC " +
    metrics.roc_auc.toFixed(3) + " · " + metrics.train_rows + " train / " +
    metrics.test_rows + " test sessions (" + formatUsDate(metrics.test_start) +
    "–" + formatUsDate(metrics.test_end) + ")";
  if (data.trees_total) summary += " · " + data.trees_up + "/" + data.trees_total + " trees lean UP";
  document.getElementById("us-model-summary").textContent = summary;
  if (data.feature_importance) {
    const list = document.getElementById("us-feature-importance");
    Object.entries(data.feature_importance).sort((a, b) => b[1] - a[1]).forEach(([name, value]) => {
      const item = document.createElement("li");
      item.textContent = name.replace(/_/g, " ") + ": " + (value * 100).toFixed(1) + "%";
      list.appendChild(item);
    });
    document.getElementById("us-importance-block").hidden = false;
  }
}

// If the file can't load: a friendly message instead of shimmering forever
function showError() {
  stopLoading();
  document.getElementById("prediction").textContent = "Prediction unavailable";
  document.getElementById("probability").textContent = "Could not load today's data. Please try again later.";
  document.getElementById("strength-badge").hidden = true;
  document.getElementById("explanation").textContent = "";
  showUsError();
}

// Get prediction.json and show it. try/catch = Python's try/except
async function loadPrediction() {
  try {
    // cache "no-store" = always get the newest file, not an old saved copy
    const response = await fetch("prediction.json", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);  // e.g. 404 -> go to catch
    const data = await response.json();   // JSON text -> JS object (like a Python dict)
    showPrediction(data);
    try { showUsPrediction(data.us); }
    catch (error) { console.error(error); showUsError(); }
  } catch (error) {
    console.error(error);   // real error, for developers (browser console)
    showError();            // friendly message, for visitors
  }
}

loadPrediction();   // run once when the page opens


// ---- Stage 8: live chat, shown as message bubbles ----
const chatLog = document.getElementById("chat-log");

// Add one bubble ("user" = right, dark; "bot" = left, white) and scroll to it
function addBubble(text, who) {
  const bubble = document.createElement("div");
  bubble.className = "bubble " + who;
  bubble.textContent = text;   // textContent: never run as code
  chatLog.appendChild(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;   // scroll the message area to the newest bubble
  return bubble;
}

// Sends the question to /api/chat (api/chat.py on Vercel) and shows the answer
async function askQuestion() {
  const input = document.getElementById("question");
  const button = document.getElementById("ask-button");
  const question = input.value.trim();   // trim() = Python's strip()

  // WHY button.disabled check: no second request while the first is still waiting
  if (!question || button.disabled) return;

  button.disabled = true;   // grey out: protects the free Gemini quota
  addBubble(question, "user");
  input.value = "";

  // "Typing" bubble with 3 blinking dots while we wait
  const reply = addBubble("", "bot typing");
  for (let i = 0; i < 3; i++) reply.appendChild(document.createElement("span")).className = "dot";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",                                   // POST = we are SENDING data
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: question }),     // JS object -> JSON text
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    reply.textContent = data.answer;     // replaces the dots with the answer
  } catch (error) {
    console.error(error);
    reply.textContent = "Sorry, the chat is not available right now. Please try again later.";
  } finally {
    reply.classList.remove("typing");
    chatLog.scrollTop = chatLog.scrollHeight;
    button.disabled = false;             // finally = runs whether it worked or failed
  }
}

// Run askQuestion when the button is clicked, or when Enter is pressed in the text box
document.getElementById("ask-button").addEventListener("click", askQuestion);
document.getElementById("question").addEventListener("keydown", function (event) {
  if (event.key === "Enter") askQuestion();
});

// Example questions: one click puts the text in the box and asks it
document.querySelectorAll(".example").forEach(function (exampleButton) {
  exampleButton.addEventListener("click", function () {
    document.getElementById("question").value = exampleButton.textContent;
    askQuestion();
  });
});

// Phones: the floating "Ask AI" button jumps to the chat and puts the cursor in the box
const fab = document.getElementById("ask-fab");
const chatPanel = document.getElementById("chat");
fab.addEventListener("click", function (event) {
  event.preventDefault();   // we do our own smooth scroll instead of the link's instant jump
  chatPanel.scrollIntoView({ behavior: "smooth" });
  document.getElementById("question").focus({ preventScroll: true });
});
// IntersectionObserver = tells us when the chat is on screen -> hide the button then
new IntersectionObserver(function (entries) {
  fab.classList.toggle("hide", entries[0].isIntersecting);
}).observe(chatPanel);

// ---- Light / dark mode toggle ----
// index.html already picked the starting theme; this button switches it and remembers the choice.
const themeButton = document.getElementById("theme-toggle");
function updateThemeButton() {
  const label = document.documentElement.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  themeButton.setAttribute("aria-label", label);   // for screen readers
  themeButton.title = label;                        // tooltip on hover
}
themeButton.addEventListener("click", function () {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;   // CSS switches every colour instantly
  try { localStorage.setItem("volsense-theme", next); } catch (e) {}   // remember (may be blocked: fine)
  updateThemeButton();

  document.dispatchEvent(new Event("themechange"));   // tells vix-chart.js to redraw in the new colours
});
updateThemeButton();

// Keep market calculations in Python; these tabs only show one market at a time.
const marketTabs = Array.from(document.querySelectorAll("[data-market-tab]"));
const marketPanel = document.getElementById("market-panel");

function selectMarket(market, moveFocus) {
  const activeTab = marketTabs.find((tab) => tab.dataset.marketTab === market);
  if (!activeTab) return;

  marketTabs.forEach((tab) => {
    const selected = tab === activeTab;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    tab.classList.toggle("active", selected);
  });
  marketPanel.setAttribute("aria-labelledby", activeTab.id);
  document.documentElement.dataset.market = market;
  document.querySelectorAll(".content [data-market]").forEach((section) => {
    section.hidden = section.dataset.market !== market;
  });
  document.querySelectorAll(".examples [data-market]").forEach((example) => {
    example.hidden = example.dataset.market !== market;
  });
  if (moveFocus) activeTab.focus();
  window.dispatchEvent(new Event("resize"));
  document.dispatchEvent(new CustomEvent("marketchange", { detail: { market: market } }));
}

marketTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectMarket(tab.dataset.marketTab, false));
  tab.addEventListener("keydown", (event) => {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % marketTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + marketTabs.length) % marketTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = marketTabs.length - 1;
    else return;
    event.preventDefault();
    selectMarket(marketTabs[nextIndex].dataset.marketTab, true);
  });
});
