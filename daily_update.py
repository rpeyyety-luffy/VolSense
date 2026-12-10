"""
daily_update.py - Stage 5 of VolSense.

One command refreshes both markets and saves their forecasts for the website:
  India + US data -> separate features/models/explanations -> public/prediction.json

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
from us_data import build_dataset as build_us_dataset, save_dataset as save_us_dataset
from us_data import CSV_PATH as US_MARKET_CSV
from us_features import build_features as build_us_features, save_features as save_us_features
from us_agent import explain_prediction as explain_us_prediction
from us_track_record import load_log as load_us_log, backfill as backfill_us
from us_track_record import record_live as record_us_live
from us_track_record import fill_outcomes as fill_us_outcomes, save_log as save_us_log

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


def build_us_history():
    """Build the US chart history and quartile zones from Cboe VIX data."""
    vix = pd.read_csv(US_MARKET_CSV, index_col="Date", parse_dates=True)["vix_close"]
    average = vix.rolling(20).mean()
    recent = pd.DataFrame({"vix": vix, "avg20": average}).dropna().tail(HISTORY_DAYS)
    history = [{"date": str(date.date()), "vix": round(float(row.vix), 2),
                "avg20": round(float(row.avg20), 2)} for date, row in recent.iterrows()]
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
    print("Step 1/5: downloading India data ...")
    save_dataset(build_dataset())

    print("\nStep 2/5: building India features ...")
    save_features(build_features())

    print("\nStep 3/5: India prediction + Gemini explanation ...")
    result = explain_prediction()
    previous = load_previous()
    result = keep_last_good_explanation(result, previous)
    result["history"], result["zones"] = build_history()   # for the website's VIX chart

    # Track record: save today's REAL call, and fill in results for calls from 5+ trading days ago
    log = load_log()
    record_live(result, log)
    fill_outcomes(log)
    save_log(log)

    print("\nStep 4/5: US data, features, model and Gemini explanation ...")
    save_us_dataset(build_us_dataset())
    save_us_features(build_us_features())
    us_result = explain_us_prediction()
    old_us = previous.get("us") if previous else None
    us_result = keep_last_good_explanation(us_result, old_us)
    us_result["history"], us_result["zones"] = build_us_history()
    us_log = load_us_log()
    if not us_log:
        backfill_us(us_log)
    record_us_live(us_result, us_log)
    fill_us_outcomes(us_log)
    save_us_log(us_log)
    result["us"] = us_result

    # When this update ran, in India time, e.g. "2026-11-27 16:35 IST"
    result["updated_at"] = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y-%m-%d %H:%M IST")

    print("\nStep 5/5: saving both forecasts ...")
    os.makedirs("public", exist_ok=True)
    with open(OUTPUT_JSON, "w") as f:  # "w" = write (replace the old file)
        json.dump(result, f, indent=2)  # indent=2: neat, readable, one item per line

    fresh = "fresh" if result["explanation_is_fresh"] else f"reused from {result['explanation_date']}"
    print(f"Saved {OUTPUT_JSON}: VIX {result['prediction']} "
          f"({result['probability_up']:.0%} chance of rise), explanation {fresh}")
    us_fresh = "fresh" if result["us"]["explanation_is_fresh"] else \
        f"reused from {result['us']['explanation_date']}"
    print(f"US VIX {result['us']['prediction']} "
          f"({result['us']['probability_up']:.0%} chance of rise), explanation {us_fresh}")


if __name__ == "__main__":
    main()
