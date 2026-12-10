"""Explain the US VIX forecast using the existing Gemini retry/fallback logic."""

import pandas as pd

from agent import ask_gemini, signal_strength
from us_features import OUTPUT_CSV
from us_model import predict_today


def get_market_context():
    """Read the latest US VIX and S&P 500 values used in the forecast."""
    data = pd.read_csv(OUTPUT_CSV, index_col="Date", parse_dates=True)
    latest = data.iloc[-1]
    return {
        "vix": round(float(latest["vix_close"]), 2),
        "vix_vs_avg20_pct": round(float(latest["vix_vs_avg20"]) * 100, 1),
        "vix_change_5d_pct": round(float(latest["vix_change_5d"]) * 100, 1),
        "sp500_return_5d_pct": round(float(latest["sp500_return_5d"]) * 100, 1),
    }


def build_prompt(prediction, context, strength):
    """Ask Gemini to explain US VIX facts without making a trade recommendation."""
    direction = "rise" if prediction["prediction"] == "UP" else "fall"
    metrics = prediction["test_metrics"]
    return f"""Explain this US volatility forecast to US options learners.
Use only these facts:
- Cboe VIX is more likely to {direction} over the next 5 US trading sessions.
- Chance of a rise: {prediction["probability_up"]:.0%}; signal: {strength}.
- Cboe VIX: {context["vix"]}; vs 20-day average: {context["vix_vs_avg20_pct"]:+.1f}%.
- VIX 5-session change: {context["vix_change_5d_pct"]:+.1f}%.
- S&P 500 5-session change: {context["sp500_return_5d_pct"]:+.1f}%.
- Past holdout accuracy: {metrics["accuracy"]:.1%}; baseline: {metrics["baseline_accuracy"]:.1%}.
In 4 to 6 short sentences, explain what rising or falling volatility can mean
for option buyers and sellers. Explain any options term you use.
Do not recommend a specific trade or change the forecast. If the signal is weak,
say the outlook is uncertain. End with exactly: Educational, not financial advice.
"""


def explain_prediction():
    """Return the US forecast, current market context, and Gemini explanation."""
    prediction = predict_today()
    context = get_market_context()
    strength = signal_strength(prediction["probability_up"])
    result = dict(prediction)
    result.update(context)
    result["strength"] = strength
    result["explanation"] = ask_gemini(build_prompt(prediction, context, strength))
    return result
