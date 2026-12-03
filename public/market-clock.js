// market-clock.js - live India time + NSE market status (open / pre-open / closed) + countdown.
// Display only. Separate file on purpose: if it fails, the prediction, chart and chat still work.

const PREOPEN_MIN = 9 * 60;        // 9:00 AM  (minutes after midnight)
const OPEN_MIN = 9 * 60 + 15;      // 9:15 AM  market opens
const CLOSE_MIN = 15 * 60 + 30;    // 3:30 PM  market closes

// NSE trading holidays as "YYYY-MM-DD". Copy them from NSE's official holiday calendar each year.
// WHY: without this list, the clock would say "Open" on a holiday like Diwali.
const NSE_HOLIDAYS = [
  "2026-12-25",   // Christmas
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// The current date and time IN INDIA, wherever the visitor is
function indiaNow() {
  const parts = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),   // e.g. 10:30 -> 630
  };
}

// Date "k days from today" (in India): its "YYYY-MM-DD" text and weekday number (0 = Sunday)
function dayInfo(now, k) {
  const d = new Date(Date.UTC(now.year, now.month - 1, now.day + k));   // Date.UTC handles month ends
  return { iso: d.toISOString().slice(0, 10), weekday: d.getUTCDay() };
}

function isTradingDay(info) {
  return info.weekday !== 0 && info.weekday !== 6 && !NSE_HOLIDAYS.includes(info.iso);
}

// 265 -> "4h 25m",  40 -> "40m"
function duration(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? h + "h " + m + "m" : m + "m";
}

// The next trading day after today, as "tomorrow" or a weekday name like "Mon"
function nextOpenLabel(now) {
  for (let k = 1; k <= 10; k++) {
    const info = dayInfo(now, k);
    if (isTradingDay(info)) return "Opens " + (k === 1 ? "tomorrow" : WEEKDAYS[info.weekday]) + " 9:15 AM";
  }
  return "Opens on the next trading day";
}

function tick() {
  // Clock: "9:42:15 PM"
  document.getElementById("ist-clock").textContent = new Date().toLocaleTimeString("en-US",
    { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: "2-digit" });

  const now = indiaNow();
  const today = dayInfo(now, 0);
  let status, label, countdown;
  if (isTradingDay(today) && now.minutes >= OPEN_MIN && now.minutes < CLOSE_MIN) {
    status = "open";     label = "Open";     countdown = "Closes in " + duration(CLOSE_MIN - now.minutes);
  } else if (isTradingDay(today) && now.minutes >= PREOPEN_MIN && now.minutes < OPEN_MIN) {
    status = "preopen";  label = "Pre-open"; countdown = "Opens in " + duration(OPEN_MIN - now.minutes);
  } else {
    status = "closed";   label = "Closed";
    countdown = isTradingDay(today) && now.minutes < PREOPEN_MIN ? "Opens today 9:15 AM" : nextOpenLabel(now);
  }
  const pill = document.getElementById("market-status");
  pill.className = "status-pill " + status;   // CSS colours the dot; the word is always shown too
  pill.textContent = label;
  document.getElementById("market-countdown").textContent = countdown;
}

tick();
setInterval(tick, 1000);   // update every second
