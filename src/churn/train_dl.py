"""Train a small neural network with PyTorch and measure it fairly."""

import copy

import numpy as np
import torch
from sklearn.model_selection import StratifiedKFold, train_test_split
from torch import nn

from churn.data import RANDOM_STATE, clean_data, load_data, split_data
from churn.evaluate import FOLDS, compute_metrics
from churn.features import build_preprocessor, split_features_target

HIDDEN_NEURONS = 16
LEARNING_RATE = 0.01
BATCH_SIZE = 64  # customers seen before each weight update
MAX_EPOCHS = 200
PATIENCE = 10  # stop after this many epochs without a better validation loss


def build_network(n_inputs):
    return nn.Sequential(
        nn.Linear(n_inputs, HIDDEN_NEURONS),  # weights and biases of the hidden layer
        nn.ReLU(),  # activation: negative scores become 0
        nn.Linear(HIDDEN_NEURONS, 1),  # output neuron: one score
    )


def to_tensor(values):
    """PyTorch works with tensors, which are similar to NumPy arrays."""
    return torch.tensor(np.asarray(values), dtype=torch.float32)


def train_network(X_fit, y_fit, X_val, y_val, seed=RANDOM_STATE):
    """Learn from the fit data. Use the validation data to decide when to stop."""
    torch.manual_seed(seed)  # same starting weights and shuffling every run
    network = build_network(X_fit.shape[1])
    # This loss applies the sigmoid itself, so the network outputs a raw score.
    loss_function = nn.BCEWithLogitsLoss()
    optimizer = torch.optim.Adam(network.parameters(), lr=LEARNING_RATE)

    best_loss, best_weights, best_epoch = float("inf"), None, 0
    history = []

    for epoch in range(1, MAX_EPOCHS + 1):
        network.train()
        order = torch.randperm(len(X_fit))  # shuffle the customers
        for start in range(0, len(X_fit), BATCH_SIZE):
            batch = order[start : start + BATCH_SIZE]
            scores = network(X_fit[batch]).squeeze(1)  # 1. forward pass (guess)
            loss = loss_function(scores, y_fit[batch])  # 2. loss (how wrong)
            optimizer.zero_grad()  # clear old gradients
            loss.backward()  # 3. backpropagation (find gradients)
            optimizer.step()  # 4. update the weights

        network.eval()
        with torch.no_grad():  # only measuring, no learning
            train_loss = loss_function(network(X_fit).squeeze(1), y_fit).item()
            val_loss = loss_function(network(X_val).squeeze(1), y_val).item()
        history.append((epoch, train_loss, val_loss))

        if val_loss < best_loss:
            best_loss, best_epoch = val_loss, epoch
            best_weights = copy.deepcopy(network.state_dict())
        elif epoch - best_epoch >= PATIENCE:
            break  # early stopping

    network.load_state_dict(best_weights)  # go back to the best epoch
    network.eval()
    return network, best_epoch, history


def cross_validate(X, y, seed=RANDOM_STATE):
    """Same 5 folds as the other models: one churn probability per customer."""
    folds = StratifiedKFold(n_splits=FOLDS, shuffle=True, random_state=RANDOM_STATE)
    probability = np.zeros(len(X))
    runs = []

    for learn_rows, check_rows in folds.split(X, y):
        # Take the early-stopping data out of the learning part only.
        fit_rows, val_rows = train_test_split(
            learn_rows, test_size=0.15, random_state=seed, stratify=y.iloc[learn_rows]
        )
        preprocessor = build_preprocessor()
        X_fit = to_tensor(preprocessor.fit_transform(X.iloc[fit_rows]))
        X_val = to_tensor(preprocessor.transform(X.iloc[val_rows]))
        X_check = to_tensor(preprocessor.transform(X.iloc[check_rows]))

        network, best_epoch, history = train_network(
            X_fit, to_tensor(y.iloc[fit_rows]), X_val, to_tensor(y.iloc[val_rows]), seed
        )
        with torch.no_grad():
            probability[check_rows] = torch.sigmoid(network(X_check).squeeze(1)).numpy()
        runs.append((best_epoch, history))

    return probability, runs


def main():
    train, _ = split_data(clean_data(load_data()))  # the test table stays unused
    X, y = split_features_target(train)

    probability, runs = cross_validate(X, y)
    m = compute_metrics(y, probability)

    print("Fold 1, loss during training:")
    best_epoch, history = runs[0]
    for epoch, train_loss, val_loss in history:
        if epoch in (1, 2, 5, 10, best_epoch, len(history)) or epoch % 20 == 0:
            note = "  <- best (weights kept)" if epoch == best_epoch else ""
            print(f"  epoch {epoch:3}  train={train_loss:.4f}  validation={val_loss:.4f}{note}")

    print("best epoch in each fold:", [run[0] for run in runs])
    print(
        f"\nNeural Network  accuracy={m['accuracy']:.3f}  recall={m['recall']:.3f}"
        f"  precision={m['precision']:.3f}  f1={m['f1']:.3f}  roc_auc={m['roc_auc']:.3f}"
        f"  caught={m['tp']}  false alarms={m['fp']}"
    )


if __name__ == "__main__":
    main()
