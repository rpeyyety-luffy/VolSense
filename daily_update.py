"""
daily_update.py - Stage 5 of VolSense.

One command that does the whole pipeline and saves the result for the website:
  fresh data -> features -> prediction + Gemini explanation -> public/prediction.json

GitHub Actions (Stage 7) will run this every weekday at 4:30 PM IST (after market close).
Run it with:  python3 daily_update.py
"""

import os
import json                       # turns a Python dictionary into a JSON text file
from datetime import datetime
from zoneinfo import ZoneInfo     # time zones; "Asia/Kolkata" = India time (IST)
import pandas as pd

from data import build_dataset, save_dataset, CSV_PATH as MARKET_CSV
from features import build_features, save_features
from agent import explain_prediction, FALLBACK_TEXT
from track_record import load_log, record_live, fill_outcomes, save_log

OUTPUT_JSON = os.path.join("public", "prediction.json")
HISTORY_DAYS = 126   # about 6 months of trading days, for the website's VIX chart


def build_history():
    """Last ~6 months of VIX + its 20-day average, and the Calm / High-fear zone limits."""
    vix = pd.read_csv(MARKET_CSV, index_col="Date", parse_dates=True)["vix_close"]
    avg20 = vix.rolling(20).mean()  # same backward-looking 20-day average as features.py

    history = []
    recent = pd.DataFrame({"vix": vix, "avg20": avg20}).dropna().tail(HISTORY_DAYS)
    for date, row in recent.iterrows():  # iterrows() = go through the table one row at a time
        history.append({"date": str(date.date()),
                        "vix": round(float(row["vix"]), 2),
                        "avg20": round(float(row["avg20"]), 2)})

    # WHY quartiles: zones come from OUR data since 2015, not guesses.
    # Calm = the calmest 25% of all days, High fear = the most fearful 25%.
    zones = {"calm_below": round(float(vix.quantile(0.25)), 2),
             "high_above": round(float(vix.quantile(0.75)), 2)}
    return history, zones


def load_previous():
    """Read yesterday's prediction.json if it exists, else return None."""
    if not os.path.exists(OUTPUT_JSON):
        return None  # first run ever: there is no previous file
    try:
        with open(OUTPUT_JSON) as f:  # "with" closes the file automatically afterwards
            return json.load(f)        # JSON text -> Python dictionary
    except (json.JSONDecodeError, OSError):
        return None  # WHY: a broken old file must not stop today's update


def keep_last_good_explanation(result, previous):
    """Option A: if Gemini failed today, reuse the last good explanation, labelled with its date."""
    if result["explanation"] != FALLBACK_TEXT:
        result["explanation_date"] = result["date"]  # fresh explanation for today
        result["explanation_is_fresh"] = True
        return result

    # Gemini failed today. Do we have an older real explanation to fall back on?
    if previous and previous.get("explanation") and previous["explanation"] != FALLBACK_TEXT:
        result["explanation"] = previous["explanation"]
        # WHY keep the OLD date: the website must honestly say which day it's from
        result["explanation_date"] = previous.get("explanation_date")
    else:
        result["explanation_date"] = None  # nothing good to reuse; fallback text stays
    result["explanation_is_fresh"] = False
    return result


def main():
    print("Step 1/4: downloading fresh data ...")
    save_dataset(build_dataset())

    print("\nStep 2/4: building features ...")
    save_features(build_features())

    print("\nStep 3/4: predicting + asking Gemini ...")
    result = explain_prediction()
    result = keep_last_good_explanation(result, load_previous())
    result["history"], result["zones"] = build_history()   # for the website's VIX chart

    # Track record: save today's REAL call, and fill in results for calls from 5+ trading days ago
    log = load_log()
    record_live(result, log)
    fill_outcomes(log)
    save_log(log)

    # When this update ran, in India time, e.g. "2026-11-27 16:35 IST"
    result["updated_at"] = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y-%m-%d %H:%M IST")

    print("\nStep 4/4: saving ...")
    os.makedirs("public", exist_ok=True)
    with open(OUTPUT_JSON, "w") as f:  # "w" = write (replace the old file)
        json.dump(result, f, indent=2)  # indent=2: neat, readable, one item per line

    fresh = "fresh" if result["explanation_is_fresh"] else f"reused from {result['explanation_date']}"
    print(f"Saved {OUTPUT_JSON}: VIX {result['prediction']} "
          f"({result['probability_up']:.0%} chance of rise), explanation {fresh}")


if __name__ == "__main__":
    main()
