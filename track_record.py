"""
track_record.py - an honest record of VolSense's calls, and whether they came true.

public/track_record.json holds one entry per trading day:
  date, prediction (UP/DOWN), probability_up, source, actual (UP/DOWN or None), correct (True/False or None)

source:
  "live"     = the real forecast published on the website that day (saved by daily_update.py)
  "backtest" = simulated afterwards: the model was retrained using ONLY data available on that day,
               so it could not "peek" at the answer. Clearly marked as back-tested on the website.

The result ("actual") is filled in 5 trading days later, once we know if VIX really rose.

Run once to back-fill the last 30 trading days:  python3 track_record.py
"""

import json
import os
import pandas as pd

from features import FEATURE_COLS, DAYS_AHEAD
from model import train_random_forest

LOG_PATH = os.path.join("public", "track_record.json")
FEATURES_CSV = os.path.join("data", "features.csv")
KEEP_DAYS = 60   # keep the latest 60 entries, so the file stays small


def load_log():
    """Return the list of entries, or an empty list if the file doesn't exist yet."""
    if not os.path.exists(LOG_PATH):
        return []
    with open(LOG_PATH) as f:
        return json.load(f)


def save_log(log):
    log.sort(key=lambda e: e["date"])   # oldest first. lambda = a tiny one-line function
    with open(LOG_PATH, "w") as f:
        json.dump(log[-KEEP_DAYS:], f, indent=1)


def record_live(prediction, log):
    """Add today's real forecast. A live entry replaces any back-tested entry for the same day."""
    log[:] = [e for e in log if e["date"] != prediction["date"]]   # remove old entry for this date
    log.append({"date": prediction["date"],
                "prediction": prediction["prediction"],
                "probability_up": prediction["probability_up"],
                "source": "live", "actual": None, "correct": None})


def fill_outcomes(log):
    """For entries at least 5 trading days old, look up what VIX actually did."""
    vix = pd.read_csv(FEATURES_CSV, index_col="Date", parse_dates=True)["vix_close"]
    position = {str(d.date()): i for i, d in enumerate(vix.index)}   # "2026-12-03" -> row number
    for entry in log:
        i = position.get(entry["date"])
        if entry["actual"] is not None or i is None or i + DAYS_AHEAD >= len(vix):
            continue   # already filled, unknown date, or the 5-day future hasn't happened yet
        went_up = vix.iloc[i + DAYS_AHEAD] > vix.iloc[i]   # same rule as the target in features.py
        entry["actual"] = "UP" if went_up else "DOWN"
        entry["correct"] = entry["actual"] == entry["prediction"]


def backfill(log, days=30):
    """Simulate the last `days` trading days WITHOUT peeking at the future (walk-forward test)."""
    data = pd.read_csv(FEATURES_CSV, index_col="Date", parse_dates=True)
    already = {e["date"] for e in log}
    for i in range(len(data) - days, len(data)):
        date = str(data.index[i].date())
        if date in already:
            continue   # never overwrite a real live forecast
        # WHY i - DAYS_AHEAD + 1: on day i, row j's answer (VIX 5 days later) was only known if
        # j + 5 <= i. So training may use rows 0 .. i-5 and nothing newer. No leakage.
        train = data.iloc[: i - DAYS_AHEAD + 1].dropna(subset=["target"])
        model = train_random_forest(train[FEATURE_COLS], train["target"].astype(int))
        prob_up = float(model.predict_proba(data.iloc[[i]][FEATURE_COLS])[0, 1])
        log.append({"date": date,
                    "prediction": "UP" if prob_up >= 0.5 else "DOWN",
                    "probability_up": round(prob_up, 3),
                    "source": "backtest", "actual": None, "correct": None})
        print(f"  back-tested {date}: {log[-1]['prediction']} ({prob_up:.0%})")


if __name__ == "__main__":
    log = load_log()
    print("Back-filling the last 30 trading days (retrains the model 30 times, takes a minute) ...")
    backfill(log)
    fill_outcomes(log)
    save_log(log)
    decided = [e for e in log if e["correct"] is not None]
    right = sum(1 for e in decided if e["correct"])
    print(f"Saved {LOG_PATH}: {right} of {len(decided)} calls right so far.")
