"""Calculate the numbers shown on the website's Insights page.

Run once after training:  python -m churn.report
It writes reports/metrics.json.
"""

import json

import joblib
import pandas as pd

from churn.data import PROJECT_DIR, clean_data, load_data, split_data
from churn.evaluate import compute_metrics, cross_validated_probabilities
from churn.features import split_features_target
from churn.train_dl import cross_validate
from churn.train_final import CHOSEN_MODEL, MODEL_FILE
from churn.train_ml import build_models

REPORT_FILE = PROJECT_DIR / "reports" / "metrics.json"


def churn_by(table, column):
    grouped = table.groupby(column, observed=True)["Churn"].agg(["count", "mean"])
    return [
        {"group": str(name), "customers": int(row["count"]), "rate": float(row["mean"])}
        for name, row in grouped.iterrows()
    ]


def main():
    clean = clean_data(load_data())
    train, test = split_data(clean)
    X, y = split_features_target(train)

    # 1. Every model, judged by cross-validation on the training data
    models, chosen_probability = [], None
    for name, model in build_models().items():
        probability = cross_validated_probabilities(model, X, y)
        if name == CHOSEN_MODEL:
            chosen_probability = probability
        models.append({"name": name, **compute_metrics(y, probability)})
    models.append({"name": "Neural Network", **compute_metrics(y, cross_validate(X, y)[0])})

    # 2. What happens at different thresholds (training data only)
    thresholds = []
    for step in range(1, 20):
        threshold = step / 20
        m = compute_metrics(y, chosen_probability, threshold)
        thresholds.append({"threshold": threshold, **m})

    # 3. The saved model on the test data, for display only
    X_test, y_test = split_features_target(test)
    saved = joblib.load(MODEL_FILE)
    final = compute_metrics(y_test, saved.predict_proba(X_test)[:, 1])

    grouped = clean.assign(
        tenure_group=pd.cut(
            clean["tenure"], [0, 12, 24, 48, 72],
            labels=["0-12", "13-24", "25-48", "49-72"], include_lowest=True,
        )
    )
    report = {
        "chosen_model": CHOSEN_MODEL,
        "data": {
            "customers": len(clean),
            "churn_rate": float(clean["Churn"].mean()),
            "by_contract": churn_by(grouped, "Contract"),
            "by_tenure": churn_by(grouped, "tenure_group"),
            "by_internet": churn_by(grouped, "InternetService"),
            "by_payment": churn_by(grouped, "PaymentMethod"),
        },
        "training_customers": len(train),
        "test_customers": len(test),
        "models": models,
        "thresholds": thresholds,
        "final_test": final,
    }
    REPORT_FILE.parent.mkdir(exist_ok=True)
    REPORT_FILE.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"saved {REPORT_FILE.relative_to(PROJECT_DIR)}")
    for m in models:
        print(f"  {m['name']:20} accuracy={m['accuracy']:.3f} recall={m['recall']:.3f}")
    print(f"  final test           accuracy={final['accuracy']:.3f} recall={final['recall']:.3f}")


if __name__ == "__main__":
    main()
