# About me
I'm a first-year Computer Science (Data Science) student at VIT Pune.
I know basic Python only. Right now I'm building alone; 2 teammates join later.
I must be able to explain every line to hackathon judges.

# How to teach me
- Before any code, explain the plan in simple English, step by step.
- Write at most 40 lines at a time, then stop and wait.
- Comment important lines with WHY, not just what.
- No advanced Python tricks unless you explain them first.
- After each piece, ask me one question to check I understood.
- When something fails, give hints first, not the fix, unless I say "just fix it".
- I use a Mac: python3, source venv/bin/activate.

# Project: VolSense
Predicts whether India VIX will rise or fall over the next 5 trading days,
and Gemini explains what it means for option buyers and sellers.
Hackathon: Build & Grow AI (FinTech). Deployed on Vercel (volsense.vercel.app).
No Streamlit. Python does the AI; the website only displays results.

# Build stages (in order)
1. data.py      - download India VIX (^INDIAVIX) + Nifty 50 (^NSEI) since 2015, save CSV
2. features.py  - features + target (1 if VIX higher 5 trading days later)
3. model.py     - baseline, Logistic Regression, Random Forest; predict_today()
4. agent.py     - Gemini explains the prediction; later a chat agent with tools
5. daily_update.py - writes public/prediction.json
6. public/      - HTML/CSS/JS website on Vercel reading prediction.json
7. .github/workflows/daily.yml - runs daily_update.py every weekday 4:30 PM IST
8. api/chat.py  - Vercel Python function for live chat with Gemini

# Rules
- Split data by time, never randomly.
- Features may only use data available on that day. Only target uses shift(-5).
- Never put the Gemini API key in code. It lives in .env (local) or Secrets (online).

# Progress
- Stage 1 done: data.py saves data/market_data.csv (vix_close, nifty_close/high/low).
- Stage 2 done: features.py saves data/features.csv (7 features + target; last 5 rows have NaN target).
- Stage 3 done: model.py. Train 2015-2022, test 2023-2026 (5-day gap).
  Random Forest is best: test AUC 0.581, accuracy 54.3% vs baseline 50.9%.
  predict_today() returns {date, prediction, probability_up, model}.
  It retrains on all labelled data every run (random_state=42, so same result each run). No .pkl is saved.
- Stage 4 done: agent.py. Main model gemini-3.5-flash-lite, backup gemini-3.6-flash,
  2 attempts per model (2s wait) on 503/429, then fallback text (never crashes).
  explain_prediction() returns the prediction + market numbers + strength + explanation in one dictionary.
- Stage 5 done: daily_update.py runs data -> features -> explain_prediction() and writes public/prediction.json.
  Adds updated_at (IST), explanation_date, explanation_is_fresh.
  If Gemini fails, it reuses the last good explanation with its old date (option A).
  Pushed to GitHub.
- Stage 6 done: public/index.html (structure + ids), style.css (cards, green DOWN / red UP, 2x2 on phones),
  script.js (fetch prediction.json with cache no-store, fill spots by id, try/catch -> friendly error).
  Test locally with: cd public && python3 -m http.server 8000. Live on volsense.vercel.app.
  Still manual: run daily_update.py + push each day -> Stage 7 automates this.
- Stage 7 done: first manual run succeeded (bot commit "Daily update 2026-12-03").
  Always `git pull` before pushing, because the bot commits prediction.json.
  .github/workflows/daily.yml, cron "0 11 * * 1-5" (= 4:30 PM IST),
  plus a "Run workflow" button. Python 3.14. Needs GitHub Secret GEMINI_API_KEY + workflow "Read and write" permission.
  Pipeline libraries live in requirements-pipeline.txt (daily.yml installs it).
- Requirements split: requirements.txt = only google-genai (for Vercel's chat function).
- Stage 8 done and live: /api/chat answers on volsense.vercel.app.
  Vercel settings that matter: Root Directory EMPTY (whole repo, so api/ + vercel.json are seen),
  Output Directory = public, GEMINI_API_KEY as a Secret env var (Production). Redeploy after changing settings.
  api/chat.py (handler -> answer_question(); retry+backup copied from agent.py
  on purpose so Vercel needs no pandas/sklearn; 500-char limit; no buy/sell advice; off-topic refused).
  vercel.json includes public/prediction.json in the function. Tested locally in a google-genai-only env.
  Chat box added: index.html "Ask VolSense" card, style.css section 9, script.js askQuestion()
  (POST to /api/chat, button disabled while waiting, Enter key works).
  All 8 stages built.
- Extras (local only, NOT pushed - user testing first): public/wave.js = Three.js 3D "volatility wave" banner
  (height/speed from VIX, green DOWN / red UP). public/vix-chart.js = Chart.js "India VIX trend" chart
  (VIX + dashed 20-day average, Calm/Normal/High-fear zones from 2015+ quartiles, 1M/3M/6M, hover, data table).
  daily_update.py now also writes "history" (126 days) and "zones" into prediction.json.
  Layout: 2 columns on wide screens (content left, sticky "Ask VolSense" chat right, 3 example questions);
  under 900px one column + floating "Ask AI" button that jumps to the chat.
- Professional polish (local, NOT pushed yet): Inter font + tabular numbers, top bar (logo + "Live · Updated" badge),
  prediction card with arrow, strength badge and probability bar, "i" tooltips on tiles, chat bubbles + typing dots,
  shimmer loading placeholders, "How VolSense works" section with test results, full footer with GitHub link,
  favicon.svg + og-image.png share preview (meta tags in index.html).
- Market clock + dark mode (local, NOT pushed yet): public/market-clock.js = live IST clock, NSE Open / Pre-open / Closed
  + countdown (9:15 AM-3:30 PM). NSE_HOLIDAYS list at the top must be filled from NSE's official calendar.
  Dark mode: same CSS variable names with dark values; toggle button in the top bar, follows the device on first
  visit, choice saved in localStorage; chart reads its colours from CSS and redraws on "themechange".
- 3D forest (local, NOT pushed yet): model.py predict_today() also returns tree_probs (each of the 300 trees'
  own P(VIX up)), trees_up, trees_total. Average of tree_probs == probability_up. public/forest.js draws 300
  3D trees (blue = leans DOWN, grey = unsure, orange = leans UP; red/green failed the colour-blind check).
  Hidden until built, so a missing field or no 3D support hides it quietly.
- Track record + feature importance (local, NOT pushed yet):
  track_record.py keeps public/track_record.json (last 60 calls). daily_update.py adds today's LIVE call and fills
  results 5 trading days later. Back-filled 30 days walk-forward (retrained per day on data known that day, "backtest").
  First back-fill: 17/25 right vs 14/25 for always-DOWN. daily.yml also commits track_record.json.
  model.py returns feature_importance. Top signals: Nifty volatility 20d 20.7%, Nifty 5d return 18.8%;
  vix_vs_avg20 only 10.7% (my early guess that it was most important was WRONG).
  Website: "Track record" card (track.js) and "Inside the model" card = forest + importance bar chart (importance.js). Ideas for later: chat memory / agent with tools, history chart, tune signal_strength cut-offs.