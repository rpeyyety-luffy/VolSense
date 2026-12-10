"""Keep a separate live and walk-forward record of US VIX forecasts."""

import json
import os
import pandas as pd

from model import train_random_forest
from us_features import DAYS_AHEAD, FEATURE_COLS, OUTPUT_CSV

LOG_PATH = os.path.join("public", "us_track_record.json")
KEEP_DAYS = 60


def load_log():
    if not os.path.exists(LOG_PATH):
        return []
    with open(LOG_PATH) as file:
        return json.load(file)


def save_log(log):
    log.sort(key=lambda entry: entry["date"])
    with open(LOG_PATH, "w") as file:
        json.dump(log[-KEEP_DAYS:], file, indent=1)


def record_live(prediction, log):
    """Replace any simulated call with the published forecast for the same date."""
    log[:] = [entry for entry in log if entry["date"] != prediction["date"]]
    log.append({
        "date": prediction["date"], "prediction": prediction["prediction"],
        "probability_up": prediction["probability_up"],
        "source": "live", "actual": None, "correct": None,
    })


def fill_outcomes(log):
    """Fill results only after five later US trading sessions have closed."""
    vix = pd.read_csv(OUTPUT_CSV, index_col="Date", parse_dates=True)["vix_close"]
    positions = {str(date.date()): i for i, date in enumerate(vix.index)}
    for entry in log:
        i = positions.get(entry["date"])
        if entry["actual"] is not None or i is None or i + DAYS_AHEAD >= len(vix):
            continue
        went_up = vix.iloc[i + DAYS_AHEAD] > vix.iloc[i]
        entry["actual"] = "UP" if went_up else "DOWN"
        entry["correct"] = entry["actual"] == entry["prediction"]


def backfill(log, days=30):
    """Recreate recent calls using only US data available on each forecast date."""
    data = pd.read_csv(OUTPUT_CSV, index_col="Date", parse_dates=True)
    already = {entry["date"] for entry in log}
    for i in range(max(0, len(data) - days), len(data)):
        date = str(data.index[i].date())
        if date in already:
            continue
        train = data.iloc[:i - DAYS_AHEAD + 1].dropna(subset=["target"])
        if train.empty:
            continue
        model = train_random_forest(train[FEATURE_COLS], train["target"].astype(int))
        latest = data.iloc[[i]][FEATURE_COLS]
        probability_up = float(model.predict_proba(latest)[0, 1])
        log.append({
            "date": date, "prediction": "UP" if probability_up >= 0.5 else "DOWN",
            "probability_up": round(probability_up, 3),
            "source": "backtest", "actual": None, "correct": None,
        })


if __name__ == "__main__":
    history = load_log()
    backfill(history)
    fill_outcomes(history)
    save_log(history)
