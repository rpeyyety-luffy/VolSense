# VolSense

**Know if the market will be calm or stormy, before it happens.**

VolSense forecasts whether India VIX or US Cboe VIX will rise or fall over the next five
trading sessions. Separate models use each market's data; Gemini explains the results.

Built for the **Build & Grow AI Hackathon** (FinTech track).

> ⚠️ VolSense is a risk-awareness tool, not financial advice.

---

## How it works

```
India: Yahoo Finance → data.py → features.py → model.py → agent.py
US: Cboe VIX + Yahoo S&P 500 → us_data.py → us_features.py → us_model.py → us_agent.py
Both → daily_update.py → public/prediction.json → static site on Vercel
```

The dashboard has separate India and United States tabs. Data downloading, feature creation,
training, evaluation, forecasting, explanations, and track records run in Python. Browser
JavaScript is used for displaying the generated results, charts, chat requests, theme, and tabs.

## Project structure

| File / folder | Owner | What it does |
|---|---|---|
| `data.py`, `features.py`, `model.py`, `agent.py` | India pipeline | Data, seven features, time-split model, explanation |
| `us_data.py`, `us_features.py`, `us_model.py`, `us_agent.py` | US pipeline | Cboe VIX + S&P 500, separate features/model/explanation |
| `track_record.py`, `us_track_record.py` | Both markets | Live calls, outcomes after five sessions, walk-forward back-tests |
| `daily_update.py` | Both markets | Refreshes data and writes prediction/history JSON |
| `public/` | Website | Static HTML/CSS/JS, charts, records, and generated JSON |
| `api/chat.py` | Live chat | Gemini chat with market-specific forecast facts |
| `.github/workflows/daily.yml` | Automation | Runs the daily pipeline and commits generated JSON |
| `data/` | Local pipeline data | Downloaded prices and feature CSVs; not published |

## Prediction data contract

`public/prediction.json` keeps India's existing fields at the top level. The US forecast is
a separate object under `"us"` so neither market's values or track records are mixed.

```python
{
    "date": "India data date",
    "prediction": "UP",
    "probability_up": 0.54,
    "explanation": "Gemini explanation",
    "history": [],
    "zones": {},
    "us": {
        "date": "US data date",
        "prediction": "DOWN",
        "probability_up": 0.47,
        "test_metrics": {"accuracy": 0.53, "baseline_accuracy": 0.51, "roc_auc": 0.55},
        "explanation": "US-specific Gemini explanation",
        "history": [],
        "zones": {}
    }
}
```

Each market is trained and evaluated with chronological dates, not random shuffling. Features
use only current or past sessions; the target checks whether VIX is higher five sessions later.
The numbers above show the JSON shape, not live performance.

The weekday job runs at 4:30 PM IST after the NSE close. Its US forecast uses the latest
completed Cboe/S&P 500 session, which is normally the previous US trading date.

## US market data source

Cboe publishes the official [daily VIX history CSV](https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv).
The SEC publishes company filings, not the VIX time series. S&P 500 prices are downloaded as
`^GSPC` from Yahoo Finance.

## Run locally (Mac)

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements-pipeline.txt
python3 daily_update.py
cd public
python3 -m http.server 8000
```

Open `http://localhost:8000`. Add `GEMINI_API_KEY` to a local `.env` file for AI
explanations. The daily GitHub Actions workflow needs the same key as a repository
secret; Vercel needs it as an environment variable for `/api/chat`.

## Team

- Person 1: [name] — Data + Frontend
- Person 2: [name] — ML
- Person 3: [name] — AI + App

## License

MIT
