"""Extra analysis for the website: explanations, what-if ideas and curves."""

import numpy as np
import pandas as pd

from churn.features import CATEGORICAL_FEATURES, NUMERIC_FEATURES
from churn.predict import ALL_FEATURES

# Choices that a company could try to change with an offer
ADD_ONS = ["OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport"]
STREAMING = ["StreamingTV", "StreamingMovies"]
CHANGEABLE = ["Contract", "PaymentMethod", "PaperlessBilling", *ADD_ONS, *STREAMING]


def probabilities(customers, model):
    """Churn chance for a list of customers, in one call."""
    table = pd.DataFrame(customers)[ALL_FEATURES]
    return model.predict_proba(table)[:, 1]


def average_inputs(model, X_train):
    """The prepared inputs of the average training customer."""
    return model.named_steps["preprocess"].transform(X_train).mean(axis=0)


def explain(customer, model, average):
    """How much each field moves this customer's score away from the average.

    Logistic Regression adds up weight * input. So (weight * (this customer's
    input - average input)) is exactly one input's share of the difference.
    This explains the model. It does not show what causes churn.
    """
    prepared = model.named_steps["preprocess"].transform(
        pd.DataFrame([customer])[ALL_FEATURES]
    )[0]
    parts = model.named_steps["model"].coef_[0] * (prepared - average)

    encoder = model.named_steps["preprocess"].named_transformers_["categorical"]
    # One prepared column per number, and one per category value
    widths = [1] * len(NUMERIC_FEATURES) + [len(c) for c in encoder.categories_]

    result, start = [], 0
    for name, width in zip(NUMERIC_FEATURES + CATEGORICAL_FEATURES, widths):
        result.append(
            {
                "feature": name,
                "value": customer[name],
                "impact": float(parts[start : start + width].sum()),
            }
        )
        start += width
    return sorted(result, key=lambda item: abs(item["impact"]), reverse=True)


def what_if(customer, model):
    """Change one choice at a time and see how the model's estimate moves.

    Everything else, including the charges, stays the same.
    """
    encoder = model.named_steps["preprocess"].named_transformers_["categorical"]
    allowed = dict(zip(CATEGORICAL_FEATURES, encoder.categories_))

    changes = []
    for name in CHANGEABLE:
        # "No internet service" is not a choice a customer can switch on or off
        if str(customer[name]).startswith("No internet"):
            continue
        for value in allowed[name].tolist():
            if value != customer[name] and not str(value).startswith("No internet"):
                changes.append((name, value))
    if not changes:
        return []

    variants = [{**customer, name: value} for name, value in changes]
    now = probabilities([customer], model)[0]
    best = {}
    for (name, value), p in zip(changes, probabilities(variants, model)):
        # keep only the best option of each field, and only if it lowers risk
        if p < now - 0.001 and (name not in best or p < best[name]["probability"]):
            best[name] = {
                "feature": name,
                "from": customer[name],
                "to": value,
                "probability": float(p),
                "change": float(p - now),
            }
    return sorted(best.values(), key=lambda item: item["change"])


def tenure_curves(customer, model):
    """Estimate for every tenure from 0 to 72 months, for each contract type.

    Assumption: total charges = tenure * monthly charges.
    """
    encoder = model.named_steps["preprocess"].named_transformers_["categorical"]
    contracts = encoder.categories_[CATEGORICAL_FEATURES.index("Contract")].tolist()
    months = np.arange(0, 73)

    curves = {}
    for contract in contracts:
        variants = [
            {
                **customer,
                "Contract": contract,
                "tenure": int(m),
                "TotalCharges": float(m * customer["MonthlyCharges"]),
            }
            for m in months
        ]
        curves[contract] = [round(float(p), 4) for p in probabilities(variants, model)]
    return curves
