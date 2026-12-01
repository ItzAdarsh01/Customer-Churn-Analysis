"""Load, clean and split the Telco churn data."""

from pathlib import Path

import pandas as pd
from sklearn.model_selection import train_test_split

# This file is in <project>/src/churn/, so the project folder is 2 levels up.
PROJECT_DIR = Path(__file__).resolve().parents[2]
RAW_FILE = PROJECT_DIR / "data" / "raw" / "Telco-Customer-Churn.csv"
PROCESSED_DIR = PROJECT_DIR / "data" / "processed"
REPORT_FILE = PROJECT_DIR / "reports" / "metrics.json"  # written by churn.report

TARGET = "Churn"  # the column we want to predict
TEST_SIZE = 0.2  # keep 20% of customers for the final test
RANDOM_STATE = 42  # a fixed number, so we get the same split every run


def load_data(path=RAW_FILE):
    """Read the original CSV into a table."""
    return pd.read_csv(path)


def clean_data(df):
    """Return a cleaned copy of the table. The input is not changed."""
    df = df.copy()

    # TotalCharges is text because some cells are blank.
    # errors="coerce" turns anything that is not a number into NaN (missing).
    total = pd.to_numeric(df["TotalCharges"], errors="coerce")

    # We expect missing totals only for customers with 0 months (nothing billed
    # yet, as far as we can tell). Stop if there is any other kind of bad value.
    unexpected = total.isna() & (df["tenure"] != 0)
    if unexpected.any():
        raise ValueError(f"{unexpected.sum()} bad TotalCharges values where tenure is not 0")
    df["TotalCharges"] = total.fillna(0.0)

    # The target becomes a number: 1 = left, 0 = stayed.
    target = df[TARGET].map({"No": 0, "Yes": 1})
    if target.isna().any():
        raise ValueError("Churn must contain only 'Yes' or 'No'")
    df[TARGET] = target.astype(int)

    # An ID only names a customer, so the model should not learn from it.
    return df.drop(columns=["customerID"])


def split_data(df):
    """Split into a training table and a test table."""
    return train_test_split(
        df,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=df[TARGET],  # keep the same churn percentage in both parts
    )


def main():
    raw = load_data()
    clean = clean_data(raw)
    train, test = split_data(clean)

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    train.to_csv(PROCESSED_DIR / "train.csv", index=False)
    test.to_csv(PROCESSED_DIR / "test.csv", index=False)

    for name, table in [("raw", raw), ("clean", clean), ("train", train), ("test", test)]:
        rate = (table[TARGET].isin([1, "Yes"])).mean()
        print(f"{name:5}  rows={len(table):5}  columns={table.shape[1]}  churn={rate:.2%}")


# Run main() only when this file is run directly, not when it is imported.
if __name__ == "__main__":
    main()
