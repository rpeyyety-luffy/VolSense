"""Train and evaluate a separate five-session US VIX direction model."""

import pandas as pd
from sklearn.metrics import accuracy_score, roc_auc_score

from model import train_logistic, train_random_forest
from us_features import DAYS_AHEAD, FEATURE_COLS, OUTPUT_CSV

TRAIN_END = "2022-12-31"
TEST_START = "2023-01-01"


def load_features():
    """Return labelled history and the newest row for today's forecast."""
    data = pd.read_csv(OUTPUT_CSV, index_col="Date", parse_dates=True)
    return data.dropna(subset=["target"]), data.tail(1)


def time_split(labelled):
    """Train on past dates, test on later dates, and leave a five-session gap."""
    train = labelled[labelled.index <= TRAIN_END].iloc[:-DAYS_AHEAD]
    test = labelled[labelled.index >= TEST_START]
    return (
        train[FEATURE_COLS], train["target"].astype(int),
        test[FEATURE_COLS], test["target"].astype(int),
    )


def baseline_accuracy(y_train, y_test):
    """Score the test set by always guessing the training set's common outcome."""
    return (y_test == y_train.mode()[0]).mean()


def evaluate(name, model, X_test, y_test):
    """Measure one fitted model on the later, unseen test dates."""
    probability_up = model.predict_proba(X_test)[:, 1]
    return {
        "model": name,
        "accuracy": accuracy_score(y_test, probability_up >= 0.5),
        "roc_auc": roc_auc_score(y_test, probability_up),
    }


def compare_models():
    """Choose Logistic Regression or Random Forest using US holdout ROC-AUC."""
    labelled, _ = load_features()
    X_train, y_train, X_test, y_test = time_split(labelled)
    if X_train.empty or X_test.empty:
        raise ValueError("Not enough US VIX history for the configured time split.")

    logistic = evaluate("Logistic Regression",
                        train_logistic(X_train, y_train), X_test, y_test)
    forest = evaluate("Random Forest",
                      train_random_forest(X_train, y_train), X_test, y_test)
    best = max([logistic, forest], key=lambda score: score["roc_auc"])
    metrics = {
        "accuracy": round(best["accuracy"], 3),
        "baseline_accuracy": round(baseline_accuracy(y_train, y_test), 3),
        "roc_auc": round(best["roc_auc"], 3),
        "train_rows": len(y_train),
        "test_rows": len(y_test),
        "test_start": str(X_test.index[0].date()),
        "test_end": str(X_test.index[-1].date()),
    }
    return best["model"], metrics


def predict_today():
    """Retrain the selected model on all labelled US sessions and forecast the latest."""
    model_name, metrics = compare_models()
    labelled, latest = load_features()
    X_all, y_all = labelled[FEATURE_COLS], labelled["target"].astype(int)
    if model_name == "Random Forest":
        model = train_random_forest(X_all, y_all)
    else:
        model = train_logistic(X_all, y_all)
    x_today = latest[FEATURE_COLS]
    probability_up = float(model.predict_proba(x_today)[0, 1])
    result = {
        "date": str(latest.index[0].date()),
        "prediction": "UP" if probability_up >= 0.5 else "DOWN",
        "probability_up": round(probability_up, 3),
        "model": model_name,
        "test_metrics": metrics,
    }
    if model_name == "Random Forest":
        votes = [float(tree.predict_proba(x_today.to_numpy())[0, 1])
                 for tree in model.estimators_]
        result["tree_probs"] = [round(value, 2) for value in votes]
        result["trees_up"] = sum(value > 0.5 for value in votes)
        result["trees_total"] = len(votes)
        result["feature_importance"] = {
            name: round(float(value), 3)
            for name, value in zip(FEATURE_COLS, model.feature_importances_)
        }
    return result
