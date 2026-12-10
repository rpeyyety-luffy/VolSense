"""Build backward-looking features and the five-session US VIX target."""

import os
import pandas as pd

from us_data import CSV_PATH as MARKET_CSV

OUTPUT_CSV = os.path.join("data", "us_features.csv")
DAYS_AHEAD = 5
FEATURE_COLS = [
    "vix_change_1d",
    "vix_change_5d",
    "vix_vs_avg20",
    "sp500_return_1d",
    "sp500_return_5d",
    "sp500_range",
    "sp500_volatility_20d",
]


def build_features():
    """Create US market clues; only the target uses future VIX values."""
    data = pd.read_csv(MARKET_CSV, index_col="Date", parse_dates=True)
    vix, sp500 = data["vix_close"], data["sp500_close"]
    data["vix_change_1d"] = vix.pct_change(1)
    data["vix_change_5d"] = vix.pct_change(5)
    data["vix_vs_avg20"] = vix / vix.rolling(20).mean() - 1
    data["sp500_return_1d"] = sp500.pct_change(1)
    data["sp500_return_5d"] = sp500.pct_change(5)
    data["sp500_range"] = (data["sp500_high"] - data["sp500_low"]) / sp500
    data["sp500_volatility_20d"] = data["sp500_return_1d"].rolling(20).std()
    future_vix = vix.shift(-DAYS_AHEAD)
    data["target"] = (future_vix > vix).astype(float).where(future_vix.notna())
    return data.dropna(subset=FEATURE_COLS)


def save_features(data):
    """Save features while keeping the newest unlabelled rows for prediction."""
    data.to_csv(OUTPUT_CSV)
    labelled = data.dropna(subset=["target"])
    print(f"Saved {len(data)} rows to {OUTPUT_CSV}")
    print(f"Rows with known outcomes: {len(labelled)}")


if __name__ == "__main__":
    save_features(build_features())
