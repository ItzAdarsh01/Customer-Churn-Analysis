"""Measure how good a model is, using only the training data."""

from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from churn.data import RANDOM_STATE

FOLDS = 5


def cross_validated_probabilities(model, X, y):
    """Return one churn probability for every training customer.

    The training data is cut into 5 parts. Each time, a fresh copy of the model
    learns from 4 parts and predicts the 5th. So every prediction comes from a
    model that did not learn from that row.
    """
    folds = StratifiedKFold(n_splits=FOLDS, shuffle=True, random_state=RANDOM_STATE)
    both_columns = cross_val_predict(model, X, y, cv=folds, method="predict_proba")
    return both_columns[:, 1]  # column 0 = P(stay), column 1 = P(churn)


def compute_metrics(y_true, probability, threshold=0.5):
    """Turn probabilities into yes/no answers and score them."""
    predicted = (probability >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, predicted).ravel()
    return {
        "accuracy": accuracy_score(y_true, predicted),
        # zero_division=0: if nobody is predicted to churn, report 0
        "precision": precision_score(y_true, predicted, zero_division=0),
        "recall": recall_score(y_true, predicted),
        "f1": f1_score(y_true, predicted),
        # ROC-AUC uses the probabilities, so the threshold does not change it
        "roc_auc": roc_auc_score(y_true, probability),
        "tn": int(tn),
        "fp": int(fp),
        "fn": int(fn),
        "tp": int(tp),
    }
