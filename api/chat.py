"""
api/chat.py - Stage 8 of VolSense: live chat.

Vercel runs this ONLY when the website sends a question to /api/chat (a POST).
It adds today's prediction.json as facts, asks Gemini, and sends the answer back.

Deliberately light: only needs google-genai (no pandas / scikit-learn on Vercel).
The key comes from Vercel's Environment Variables (GEMINI_API_KEY), never from code.
"""

import json
import os
import time
from http.server import BaseHTTPRequestHandler  # Python's built-in web request tools
from google import genai
from google.genai import errors

MAIN_MODEL = "gemini-3.5-flash-lite"
BACKUP_MODEL = "gemini-3.6-flash"
RETRY_CODES = (429, 503)
WAIT_SECONDS = [2]
MAX_QUESTION_CHARS = 500   # WHY: stops huge messages from using up the free Gemini quota
BUSY_TEXT = "The AI is busy right now. Please try again in a few seconds."

# chat.py lives in api/, so go up one folder (..) to reach public/prediction.json
PREDICTION_FILE = os.path.join(os.path.dirname(__file__), "..", "public", "prediction.json")


def load_prediction():
    """Return today's prediction as a dictionary, or None if the file can't be read."""
    try:
        with open(PREDICTION_FILE) as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return None


def build_chat_prompt(question, p):
    """Facts (today's prediction) + the visitor's question + strict rules."""
    us = p.get("us")
    us_facts = "US forecast data is not available in today's file."
    if us:
        us_facts = f"""- Data up to: {us["date"]}
- Cboe VIX more likely {us["prediction"]} over the next 5 US trading sessions
- Chance VIX rises: {us["probability_up"]:.0%} ({us["strength"]} signal)
- Cboe VIX: {us["vix"]}, vs 20-session average: {us["vix_vs_avg20_pct"]:+.1f}%
- VIX 5-session change: {us["vix_change_5d_pct"]:+.1f}%
- S&P 500 5-session change: {us["sp500_return_5d_pct"]:+.1f}%
- US model holdout accuracy: {us["test_metrics"]["accuracy"]:.1%}"""

    return f"""You are the VolSense assistant. Explain US or Indian VIX and options
in simple English using the relevant market facts below.

INDIA FACTS:
- Data up to: {p["date"]}
- Model prediction: India VIX more likely {p["prediction"]} over the next 5 trading days
- Probability that VIX rises: {p["probability_up"]:.0%} ({p["strength"]} signal)
- India VIX: {p["vix"]}, vs 20-day average: {p["vix_vs_avg20_pct"]:+.1f}%,
  5-day change: {p["vix_change_5d_pct"]:+.1f}%, Nifty 50 5-day change: {p["nifty_return_5d_pct"]:+.1f}%
- Today's explanation: {p["explanation"]}

US FACTS (do not mix with India values):
{us_facts}

QUESTION: {question}

RULES:
- Never tell the person to buy or sell a specific option or stock. Explain ideas instead.
- Use only the US facts for US questions and only India facts for India questions.
- If it is unclear which market they mean, ask whether they mean India or the US.
- If the question is not about VIX, options, volatility or these markets, politely say
  you can only help with VolSense topics.
- If the signal is weak, say clearly that the outlook is uncertain.
- Simple English, under 120 words. Explain any options word you use.
- End with exactly: Educational, not financial advice.
"""


def try_one_model(client, model_name, prompt):
    """Same retry logic as agent.py (copied on purpose: importing agent.py would pull in
    pandas + scikit-learn, which are too heavy for Vercel). Returns text or None."""
    max_attempts = len(WAIT_SECONDS) + 1
    for attempt in range(max_attempts):
        try:
            response = client.models.generate_content(model=model_name, contents=prompt)
            return response.text.strip()
        except errors.APIError as error:
            print(f"{model_name} failed with code {error.code}")
            if error.code not in RETRY_CODES or attempt == max_attempts - 1:
                return None
            time.sleep(WAIT_SECONDS[attempt])
        except Exception as error:
            print(f"{model_name} failed: {error}")
            return None


def answer_question(question):
    """Main logic. Always returns a text answer - never crashes."""
    question = question.strip()
    if not question:
        return "Please type a question."
    if len(question) > MAX_QUESTION_CHARS:
        return f"Please keep your question under {MAX_QUESTION_CHARS} characters."

    prediction = load_prediction()
    if prediction is None:
        return "Today's forecast is not available right now. Please try again later."

    key = os.getenv("GEMINI_API_KEY")  # on Vercel: Settings -> Environment Variables
    if not key:
        print("GEMINI_API_KEY is missing")  # shows in Vercel logs, never to visitors
        return BUSY_TEXT

    client = genai.Client(api_key=key)
    prompt = build_chat_prompt(question, prediction)
    for model_name in [MAIN_MODEL, BACKUP_MODEL]:
        text = try_one_model(client, model_name, prompt)
        if text:
            return text
    return BUSY_TEXT


class handler(BaseHTTPRequestHandler):
    """Vercel requires a class named exactly 'handler'. It calls do_POST for each message."""

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))  # size of the message
            body = json.loads(self.rfile.read(length) or b"{}")  # bytes -> dictionary
            question = str(body.get("question", ""))
        except (ValueError, json.JSONDecodeError):
            question = ""  # broken message -> treated as empty, gets a polite reply

        reply = json.dumps({"answer": answer_question(question)})
        self.send_response(200)  # 200 = OK
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(reply.encode("utf-8"))  # text -> bytes, then send
