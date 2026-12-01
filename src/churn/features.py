"""Turn customer columns into the numbers that a model uses."""

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from churn.data import TARGET, clean_data, load_data, split_data

# Real quantities: bigger means "more". These get scaled.
NUMERIC_FEATURES = ["tenure", "MonthlyCharges", "TotalCharges"]

# Categories: each value is a group name. These get one-hot encoded.
# SeniorCitizen is stored as 0/1, but it is a category too.
CATEGORICAL_FEATURES = [
    "gender", "SeniorCitizen", "Partner", "Dependents", "PhoneService",
    "MultipleLines", "InternetService", "OnlineSecurity", "OnlineBackup",
    "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies",
    "Contract", "PaperlessBilling", "PaymentMethod",
]


def split_features_target(df):
    """Return X (the inputs) and y (the answers)."""
    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET]
    return X, y


def build_preprocessor():
    """Create a new preprocessor. It has not learned anything yet."""
    return ColumnTransformer(
        [
            ("numeric", StandardScaler(), NUMERIC_FEATURES),
            (
                "categorical",
                # handle_unknown="ignore": a category never seen in training
                # becomes all zeros instead of raising an error.
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                CATEGORICAL_FEATURES,
            ),
        ]
    )


def main():
    train, test = split_data(clean_data(load_data()))
    X_train, y_train = split_features_target(train)
    X_test, y_test = split_features_target(test)

    preprocessor = build_preprocessor()
    X_train_ready = preprocessor.fit_transform(X_train)  # learn from train, then convert
    X_test_ready = preprocessor.transform(X_test)  # only convert, learn nothing

    print("before:", X_train.shape, X_test.shape)
    print("after: ", X_train_ready.shape, X_test_ready.shape)

    scaler = preprocessor.named_transformers_["numeric"]
    print("\nlearned from training data:")
    for name, mean, std in zip(NUMERIC_FEATURES, scaler.mean_, scaler.scale_):
        print(f"  {name:15} mean={mean:8.2f}  std={std:8.2f}")

    print("\ncolumns after preparation:")
    for name in preprocessor.get_feature_names_out():
        print("  " + name)


if __name__ == "__main__":
    main()
