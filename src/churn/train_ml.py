"""Compare a baseline with several machine learning models."""

from sklearn.dummy import DummyClassifier
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier

from churn.data import RANDOM_STATE, clean_data, load_data, split_data
from churn.evaluate import compute_metrics, cross_validated_probabilities
from churn.features import build_preprocessor, split_features_target


def build_pipeline(model):
    """Join data preparation and a model, so they always travel together."""
    return Pipeline([("preprocess", build_preprocessor()), ("model", model)])


def build_models():
    return {
        # Learns only how common each answer is. It ignores the customer.
        "Baseline": build_pipeline(DummyClassifier(strategy="prior")),
        # max_iter: the most steps allowed while it searches for good weights
        "Logistic Regression": build_pipeline(LogisticRegression(max_iter=1000)),
        # depth 5 was the best of the depths tried in notebooks/02_decision_tree.ipynb
        "Decision Tree": build_pipeline(
            DecisionTreeClassifier(max_depth=5, random_state=RANDOM_STATE)
        ),
        # n_estimators = how many trees. max_depth 8 had the best accuracy of the
        # depths tried in notebooks/03_tune_random_forest.ipynb
        "Random Forest": build_pipeline(
            RandomForestClassifier(n_estimators=300, max_depth=8, random_state=RANDOM_STATE)
        ),
        # 50 trees had the best accuracy of the counts tried in
        # notebooks/04_gradient_boosting.ipynb
        "Gradient Boosting": build_pipeline(
            GradientBoostingClassifier(n_estimators=50, random_state=RANDOM_STATE)
        ),
    }


def main():
    # The test table is deliberately ignored (the underscore).
    train, _ = split_data(clean_data(load_data()))
    X, y = split_features_target(train)

    probabilities = {}
    print(f"{'model':20} accuracy  recall  precision     f1  roc_auc  caught  false alarms")
    for name, model in build_models().items():
        probabilities[name] = cross_validated_probabilities(model, X, y)
        m = compute_metrics(y, probabilities[name])
        print(
            f"{name:20} {m['accuracy']:8.3f}  {m['recall']:6.3f}  {m['precision']:9.3f}"
            f"  {m['f1']:5.3f}  {m['roc_auc']:7.3f}  {m['tp']:6}  {m['fp']:12}"
        )

    print("\nLogistic Regression with different thresholds")
    print("  threshold  precision  recall  false alarms  missed")
    for threshold in [0.3, 0.5, 0.7]:
        m = compute_metrics(y, probabilities["Logistic Regression"], threshold)
        print(f"  {threshold:9}  {m['precision']:9.3f}  {m['recall']:6.3f}  {m['fp']:12}  {m['fn']:6}")


if __name__ == "__main__":
    main()
