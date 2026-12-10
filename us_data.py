"""Download official Cboe VIX history and S&P 500 prices for the US pipeline."""

import os
import pandas as pd
import yfinance as yf

START_DATE = "2015-01-01"
VIX_URL = "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv"
DATA_FOLDER = "data"
CSV_PATH = os.path.join(DATA_FOLDER, "us_market_data.csv")


def build_dataset():
    """Join official VIX closes with S&P 500 prices by trading date."""
    vix = pd.read_csv(VIX_URL)
    if vix.empty:
        raise ValueError("Cboe returned no VIX history.")
    vix["DATE"] = pd.to_datetime(vix["DATE"], format="%m/%d/%Y")
    vix = vix.set_index("DATE").rename_axis("Date")
    vix = vix.loc[vix.index >= START_DATE, ["CLOSE"]].rename(
        columns={"CLOSE": "vix_close"}
    )

    sp500 = yf.download(
        "^GSPC",
        start=START_DATE,
        progress=False,
        auto_adjust=True,
        multi_level_index=False,
    )
    if sp500.empty:
        raise ValueError("No S&P 500 data received from Yahoo Finance.")
    sp500 = sp500[["Close", "High", "Low"]].rename(
        columns={"Close": "sp500_close", "High": "sp500_high", "Low": "sp500_low"}
    )
    data = vix.join(sp500, how="inner").dropna().sort_index()
    if data.empty:
        raise ValueError("Cboe VIX and S&P 500 have no matching trading dates.")
    return data


def save_dataset(data):
    """Save the joined prices for the feature-building step."""
    os.makedirs(DATA_FOLDER, exist_ok=True)
    data.to_csv(CSV_PATH)
    print(f"Saved {len(data)} rows to {CSV_PATH}")
    print(f"From {data.index[0].date()} to {data.index[-1].date()}")


if __name__ == "__main__":
    save_dataset(build_dataset())
