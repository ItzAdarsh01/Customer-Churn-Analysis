"""Train the chosen model, give it the final test, and save it."""

import joblib

from churn.data import PROJECT_DIR, clean_data, load_data, split_data
from churn.evaluate import compute_metrics
from churn.features import split_features_target
from churn.train_ml import build_models

CHOSEN_MODEL = "Logistic Regression"  # chosen using cross-validation only
THRESHOLD = 0.5
MODEL_FILE = PROJECT_DIR / "models" / "churn_model.joblib"


def main():
    train, test = split_data(clean_data(load_data()))
    X_train, y_train = split_features_target(train)
    X_test, y_test = split_features_target(test)

    # The model is a pipeline: data preparation + Logistic Regression.
    model = build_models()[CHOSEN_MODEL]
    model.fit(X_train, y_train)  # learn from ALL the training data

    probability = model.predict_proba(X_test)[:, 1]
    m = compute_metrics(y_test, probability, THRESHOLD)

    print(f"FINAL TEST: {CHOSEN_MODEL} on {len(test)} unseen customers")
    for key in ["accuracy", "precision", "recall", "f1", "roc_auc"]:
        print(f"  {key:10} {m[key]:.3f}")
    print(f"  stayed, said stay  (TN) = {m['tn']}")
    print(f"  stayed, said churn (FP) = {m['fp']}")
    print(f"  left,   said stay  (FN) = {m['fn']}")
    print(f"  left,   said churn (TP) = {m['tp']}")
    print(f"  accuracy if we always say 'stay' = {1 - y_test.mean():.3f}")

    MODEL_FILE.parent.mkdir(exist_ok=True)
    joblib.dump(model, MODEL_FILE)

    # Check that the saved file gives the same answers as the model in memory.
    # Only load joblib files you trust: loading one can run code.
    loaded = joblib.load(MODEL_FILE)
    same = (loaded.predict_proba(X_test)[:, 1] == probability).all()
    print(f"\nsaved to {MODEL_FILE.relative_to(PROJECT_DIR)}")
    print(f"loaded model gives identical predictions: {same}")


if __name__ == "__main__":
    main()
