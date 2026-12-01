"""Predict the churn chance of one new customer with the saved model."""

import math

import joblib
import pandas as pd

from churn.features import CATEGORICAL_FEATURES, NUMERIC_FEATURES
from churn.train_final import MODEL_FILE, THRESHOLD

ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES


def load_model(path=MODEL_FILE):
    """Load the saved pipeline. Only load files that you trust."""
    return joblib.load(path)


def allowed_values(model):
    """The categories that the model saw while training."""
    encoder = model.named_steps["preprocess"].named_transformers_["categorical"]
    return {
        name: values.tolist()
        for name, values in zip(CATEGORICAL_FEATURES, encoder.categories_)
    }


def find_problems(customer, model):
    """Return a list of mistakes in the input. An empty list means it is fine."""
    problems = [f"missing field: {name}" for name in ALL_FEATURES if name not in customer]
    problems += [f"unknown field: {name}" for name in customer if name not in ALL_FEATURES]

    for name in NUMERIC_FEATURES:
        if name in customer:
            value = customer[name]
            # In Python, True counts as a number, so reject it separately.
            is_number = isinstance(value, (int, float)) and not isinstance(value, bool)
            if not is_number or not math.isfinite(value) or value < 0:
                problems.append(f"{name} must be a number, 0 or more (got {value!r})")

    for name, values in allowed_values(model).items():
        if name in customer and customer[name] not in values:
            problems.append(f"{name} must be one of {values} (got {customer[name]!r})")

    return problems


def predict_churn(customer, model):
    """Return the churn probability and the yes/no answer for one customer."""
    problems = find_problems(customer, model)
    if problems:
        raise ValueError("; ".join(problems))

    table = pd.DataFrame([customer])[ALL_FEATURES]  # one row, fixed column order
    probability = float(model.predict_proba(table)[0, 1])
    return {
        "churn_probability": probability,
        "will_churn": probability >= THRESHOLD,
    }


# A made-up customer, used as an example.
EXAMPLE_CUSTOMER = {
    "gender": "Female", "SeniorCitizen": 0, "Partner": "No", "Dependents": "No",
    "tenure": 2, "PhoneService": "Yes", "MultipleLines": "No",
    "InternetService": "DSL", "OnlineSecurity": "No", "OnlineBackup": "No",
    "DeviceProtection": "No", "TechSupport": "No", "StreamingTV": "No",
    "StreamingMovies": "No", "Contract": "Month-to-month",
    "PaperlessBilling": "Yes", "PaymentMethod": "Mailed check",
    "MonthlyCharges": 90, "TotalCharges": 180,
}


def main():
    model = load_model()

    result = predict_churn(EXAMPLE_CUSTOMER, model)
    print(f"churn chance: {result['churn_probability']:.1%}")
    print("answer:", "will churn" if result["will_churn"] else "will stay")

    print("\nnow with a wrong contract:")
    try:
        predict_churn(dict(EXAMPLE_CUSTOMER, Contract="Five year"), model)
    except ValueError as error:
        print("rejected:", error)


if __name__ == "__main__":
    main()
