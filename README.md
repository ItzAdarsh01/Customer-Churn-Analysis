# Customer Churn Prediction (ChurnScope)

An end-to-end project that estimates how likely a telecom customer is to leave (**churn**). It covers data cleaning, model comparison (classic machine learning and a small neural network), a REST API and a web dashboard.

**Live demo:** https://customer-churn-analysis-pxjv.onrender.com/ ([API documentation](https://customer-churn-analysis-pxjv.onrender.com/api/docs)). It runs on a free hosting plan, so the first visit after a quiet period can take a while to load. Do not upload real customer data.

This is a learning project built on a public sample dataset. It can run locally or be deployed as a demo, and it is not production-ready.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Setup](#setup)
- [Running the application](#running-the-application)
- [Deployment](#deployment)
- [Project logic](#project-logic)
- [Results](#results)
- [API reference](#api-reference)
- [Dashboard guide](#dashboard-guide)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)

---

## Features

- A reproducible pipeline from the raw CSV file to a saved model
- A comparison of a baseline, four machine learning models and a neural network
- A FastAPI backend with input validation
- A React dashboard with:
  - live single-customer prediction
  - an explanation of each score
  - what-if analysis and a risk-by-tenure chart
  - CSV batch scoring
  - data charts, model comparison and a threshold and profit simulator
  - dark and light themes and a mobile layout

## Tech stack

| Tool | Used for |
|---|---|
| Python 3.12 | All data, model and API code |
| pandas, NumPy | Loading, cleaning and handling data |
| Matplotlib | Charts in the data exploration notebook |
| scikit-learn | Preprocessing, machine learning models, cross-validation and metrics |
| PyTorch | The neural network |
| joblib | Saving and loading the trained model |
| FastAPI, Pydantic | The web API and request validation |
| Uvicorn | The server that runs the API |
| React 19, Vite 8 | The web dashboard and its development server |

The dashboard charts are drawn with plain SVG and HTML. No chart library is used.

## Project structure

```text
Customer_churn/
├── data/
│   ├── raw/                      # Original dataset (do not edit)
│   └── processed/                # train.csv and test.csv, created by churn.data
├── notebooks/
│   ├── 01_explore_data.ipynb     # Exploratory data analysis
│   ├── 02_decision_tree.ipynb    # Tree depth and overfitting
│   ├── 03_tune_random_forest.ipynb
│   └── 04_gradient_boosting.ipynb
├── src/churn/
│   ├── data.py                   # Load, clean and split
│   ├── features.py               # Scaling and one-hot encoding
│   ├── evaluate.py               # Cross-validation and metrics
│   ├── train_ml.py               # Compare the scikit-learn models
│   ├── train_dl.py               # Train and evaluate the neural network
│   ├── train_final.py            # Train, test and save the chosen model
│   ├── predict.py                # Validate input and predict one customer
│   ├── insights.py               # Explanations, what-if ideas, tenure curves
│   └── report.py                 # Numbers for the Insights page
├── backend/
│   ├── main.py                   # FastAPI application
│   └── web.py                    # Deployment: serves the website and the API
├── frontend/
│   ├── src/
│   │   ├── main.jsx              # React entry point
│   │   ├── App.jsx               # Layout, navigation and theme
│   │   ├── lib.js                # API calls, form rules and CSV helpers
│   │   ├── styles.css
│   │   └── components/           # Predict, Batch, Insights and Charts
│   ├── index.html
│   ├── package.json
│   └── vite.config.js            # Port and API proxy
├── models/
│   └── churn_model.joblib        # Saved model, created by churn.train_final
├── reports/
│   ├── figures/                  # Charts from the first notebook
│   └── metrics.json              # Created by churn.report
├── Dockerfile                    # Builds the deployment image
├── requirements.txt              # Python dependencies for development
└── requirements-deploy.txt       # Smaller list for the live app
```

---

## Setup

The commands below are for **Windows PowerShell**. Run them from the project root unless a step says otherwise.

### Prerequisites

- **Python 3.12** (developed with 3.12.10)
- **Node.js** 20.19 or later in the 20.x line, or 22.12 or later, with npm (developed with Node 24)
- An internet connection to install packages

### 1. Create a virtual environment

A virtual environment keeps this project's packages separate from other Python projects.

```powershell
py -3.12 -m venv .venv
```

The commands in this file call `.\.venv\Scripts\python.exe` directly, so you do not need to activate the environment.

### 2. Install the Python packages

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

PyTorch is a large download. On Windows, this installs the CPU build, which is enough for this project.

### 3. Add the dataset

The project uses the **IBM Telco Customer Churn** dataset. The expected location is `data/raw/Telco-Customer-Churn.csv`. If the file is missing, download it:

```powershell
New-Item -ItemType Directory -Force data\raw
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv" -OutFile "data\raw\Telco-Customer-Churn.csv"
```

To check that you have the same file that was used for the results below:

```powershell
(Get-FileHash data\raw\Telco-Customer-Churn.csv -Algorithm SHA256).Hash
```

Expected value: `16320C9C1EC72448DB59AA0A26A0B95401046BEF5D02FD3AEB906448E3055E91`

### 4. Tell Python where the source code is

```powershell
$env:PYTHONPATH = "src"
```

This setting applies only to the current terminal. **Set it again in every new terminal.**

### 5. Build the model and the report

```powershell
.\.venv\Scripts\python.exe -m churn.train_final   # creates models/churn_model.joblib
.\.venv\Scripts\python.exe -m churn.report        # creates reports/metrics.json
```

The API needs the dataset and the saved model to start. The Insights page also needs the report. Run both commands again after you change the data, the features or the model. Restart the API afterwards.

### 6. Install the frontend packages

```powershell
cd frontend
npm install
cd ..
```

### macOS and Linux

These steps have not been tested on macOS or Linux. The equivalent commands are:

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export PYTHONPATH=src
.venv/bin/python -m churn.train_final
```

On Linux, the default PyTorch package may include GPU libraries and be much larger.

---

## Running the application

You need **two terminals**, both opened in the project root.

**Terminal 1: API**

```powershell
$env:PYTHONPATH = "src"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8020
```

**Terminal 2: dashboard**

```powershell
cd frontend
npm run dev
```

| Address | What it is |
|---|---|
| http://localhost:5173 | The dashboard |
| http://127.0.0.1:8020/docs | Interactive API documentation |
| http://127.0.0.1:8020/health | API status check |

Press `Ctrl+C` in each terminal to stop the services.

The dashboard calls paths that start with `/api`. The Vite development server removes that prefix and forwards each request to port 8020. If you change the API port, update `frontend/vite.config.js`.

`npm run build` creates static files in `frontend/dist/`. This proxy is part of the Vite server, so any other web server that hosts those files must route `/api` to the API itself.

### Running the other scripts

With `PYTHONPATH` set, run any step with `.\.venv\Scripts\python.exe -m <module>`:

| Module | What it does |
|---|---|
| `churn.data` | Cleans the data, writes `train.csv` and `test.csv`, and prints a summary |
| `churn.features` | Shows the data before and after preprocessing |
| `churn.train_ml` | Compares the scikit-learn models and a few thresholds |
| `churn.train_dl` | Trains and evaluates the neural network |
| `churn.train_final` | Trains the chosen model, evaluates it on the test set and saves it |
| `churn.predict` | Predicts one example customer and shows how bad input is rejected |
| `churn.report` | Writes the numbers used by the Insights page |

The training scripts read the raw file and clean and split it in memory. They do not depend on the CSV files in `data/processed/`.

To run the notebooks, open them in VS Code or another notebook editor and select the `.venv` interpreter as the kernel. The notes inside the notebooks are written in Hinglish (Hindi in Latin script mixed with English).

---

## Deployment

GitHub Pages cannot host this project on its own, because it serves only static files and this app needs a Python server.

The `Dockerfile` creates **one service** that serves both the website and the API:

1. It builds the React website.
2. It installs the packages in `requirements-deploy.txt`. PyTorch is not included.
3. It trains the model from the raw dataset.
4. It starts `backend/web.py`, which serves the website at `/` and the API under `/api`.

The Insights page uses the committed `reports/metrics.json`. If you change the data, features or model, run `churn.report` locally and commit the new file. Keep the package versions in the two requirements files the same.

### Test the image locally

This needs Docker.

```powershell
docker build -t churn-web .
docker run --rm -p 8090:10000 churn-web
```

Open http://localhost:8090. The API documentation is at http://localhost:8090/api/docs.

In a local test with a 512 MB memory limit, the container used about 137 MB after scoring the full dataset.

### Deploy on Render

1. Sign in to [Render](https://render.com) and create a new **Web Service**.
2. Connect this GitHub repository, or enter its public URL.
3. Set the branch to `main` and the language to **Docker**.
4. Choose the **Free** instance type.
5. Set the health check path to `/api/health` (optional).
6. Create the service and wait for the build to finish.

No environment variables are needed. The server reads the `PORT` variable if the host sets it.

Free instances stop after a period without traffic, so the first request after that is slow. Check Render's current plan limits before relying on them.

> The live app is public and has no authentication. Do not upload real customer data.

---

## Project logic

### Overview

```text
Raw CSV → Clean → Split → Preprocess → Compare models → Choose one → Test → Save → API → Dashboard
```

### 1. The problem

This is **supervised binary classification**. The model learns from past customers whose outcome is known and predicts one of two classes:

- `1`: the customer left
- `0`: the customer stayed

It also returns a probability, which can be used to rank customers by risk.

### 2. The data

The dataset has **7,043 customers** and **21 columns**. About **26.5%** of them churned, so the two classes are imbalanced.

Some patterns in the data:

| Group | Churn rate |
|---|---|
| Month-to-month contract | 42.7% |
| One-year contract | 11.3% |
| Two-year contract | 2.8% |
| Tenure of 0–12 months | 47.4% |
| Tenure of 49–72 months | 9.5% |
| Fiber optic internet | 41.9% |
| Electronic check payment | 45.3% |

These are associations. They do not show what **causes** churn.

### 3. Cleaning (`data.py`)

- `TotalCharges` is read as text because **11 cells are blank**. All 11 customers have a tenure of 0, so the value is set to `0`. Any other invalid value stops the script with an error.
- `Churn` is converted from `Yes` and `No` to `1` and `0`.
- `customerID` is removed because an ID should not be used for prediction.

### 4. Train and test split

The data is split **80/20**: 5,634 customers for training and 1,409 for testing.

- The split is **stratified**, so both parts have about the same churn rate.
- `random_state=42` produces the same split on every run with the same data and library versions.

Models and settings were compared using the training data only. The test set was kept for the final evaluation.

### 5. Preprocessing (`features.py`)

| Columns | Step | Reason |
|---|---|---|
| 3 numeric: `tenure`, `MonthlyCharges`, `TotalCharges` | `StandardScaler` | Puts the numbers on a similar scale |
| 16 categorical, including `SeniorCitizen` | `OneHotEncoder` | Converts each category into 0/1 columns |

The **19 input features** become **46 columns**. A category that was not seen during training is encoded as all zeros by the encoder. The API rejects such values before they reach the model.

Preprocessing and the model are joined in a scikit-learn **`Pipeline`**:

- The scaler and encoder learn only from the data used for fitting. This prevents **data leakage** from the rows used for evaluation.
- Training and prediction use the same preprocessing, because the whole pipeline is saved as one file.

The neural network uses the same preprocessor. It is fitted separately inside each cross-validation fold.

### 6. How models are evaluated (`evaluate.py`)

Models are compared with **5-fold stratified cross-validation** on the training data. The data is divided into five parts. A new model learns from four parts and predicts the fifth. This is repeated until every training customer has one prediction from a model that did not learn from that row.

| Metric | Question it answers |
|---|---|
| Accuracy | What share of all predictions is correct? |
| Precision | Of the customers predicted to leave, how many left? |
| Recall | Of the customers who left, how many were found? |
| F1 | A single score that balances precision and recall |
| ROC-AUC | How well does the model rank churners above other customers, across all thresholds? |

Accuracy alone is misleading here. A model that always predicts "stay" reaches 73.5% accuracy but finds **no** churners.

### 7. Models compared

| Model | How it works | Settings |
|---|---|---|
| Baseline | Gives every customer the overall churn rate, so it always predicts "stay" | `strategy="prior"` |
| Logistic Regression | Adds weighted inputs and converts the total into a probability with the sigmoid function | `max_iter=1000` |
| Decision Tree | Asks a series of yes/no questions | `max_depth=5` |
| Random Forest | Combines many trees, each trained on a random sample of the data | 300 trees, `max_depth=8` |
| Gradient Boosting | Adds trees one by one, each correcting earlier errors | 50 trees |
| Neural Network | A small feedforward network, described below | See below |

Other settings use the library defaults. Tuning was limited:

- **Decision Tree:** a few values of `max_depth` were compared.
- **Random Forest:** a few values of `max_depth` were compared.
- **Gradient Boosting:** a few tree counts were compared.

No full grid search was run, and the settings of Logistic Regression and the neural network were not tuned.

The notebooks show **overfitting**. An unlimited decision tree scored 99.8% accuracy on data it had seen but only 73.2% in cross-validation. With a depth of 5, the cross-validation accuracy was 79.3%.

### 8. The neural network (`train_dl.py`)

It is a feedforward artificial neural network (a **multi-layer perceptron**) with one hidden layer, built in PyTorch:

```text
46 inputs → 16 hidden neurons (ReLU) → 1 output neuron → sigmoid → churn probability
```

| Setting | Value |
|---|---|
| Loss | Binary cross-entropy (`BCEWithLogitsLoss`, which applies the sigmoid during training) |
| Optimizer | Adam, learning rate 0.01 |
| Batch size | 64 |
| Maximum epochs | 200 |
| Early stopping | Stops after 10 epochs without a better validation loss and restores the best weights |
| Validation data | 15% of the learning data in each fold |

For each batch, training does a forward pass, calculates the loss, finds the gradients with backpropagation and updates the weights.

The neural network is used for **comparison only**. The API and dashboard do not use it for predictions, and the backend runs without PyTorch. PyTorch is needed to train the network and to run `churn.report`.

### 9. Choosing the final model

**Logistic Regression** was chosen using cross-validation results:

- The differences between the strongest models were small.
- At the 50% threshold, it had the highest recall in the results table below. The neural network's recall varies with the random seed, from about 52% to 56% in a five-seed check, so Logistic Regression does not beat it on every run.
- It is simple, and its scores can be broken down by input.

The trade-off is that it raised more false alarms than Random Forest, Gradient Boosting and the neural network.

### 10. Prediction and validation (`predict.py`)

Before a prediction, the input is checked:

- All 19 fields must be present, with no unknown fields.
- Numbers must be finite and not negative.
- Each category must be one of the values seen during training.

A customer is predicted to churn when the probability is **0.5 or higher**. The check does not reject every unrealistic combination, such as a total charge that does not match the tenure and monthly charge.

> **Security note:** loading a `joblib` file can run code. Load only model files that you created or trust.

### 11. Score explanations (`insights.py`)

Logistic Regression adds up *weight × input*. For each prepared column, the explanation calculates:

```text
impact = weight × (this customer's input − average training input)
```

The impacts of the one-hot columns are added together, giving one value for each original feature.

- A positive value pushes the score towards churn compared with the average input.
- A negative value pushes it away from churn.

The values are in the model's score units (**log-odds**), not percentage points.

**What-if analysis** changes one choice at a time: contract, payment method, paperless billing, an add-on service or a streaming service. All other values, including charges, stay the same. For each field, it shows the option that lowers the estimate the most.

**Tenure curves** estimate the probability from 0 to 72 months for each contract type, assuming `TotalCharges = tenure × MonthlyCharges`.

These tools describe **how the model behaves**. They do not show why a customer leaves, or that making a change would keep the customer. Tenure and the two charge columns are correlated, so their individual effects can look surprising. For example, high monthly charges may appear to lower the risk.

---

## Results

### Cross-validation on the training data (50% threshold)

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC |
|---|---|---|---|---|---|
| Baseline | 73.5% | 0.0% | 0.0% | 0.0% | 0.500 |
| **Logistic Regression** | **80.2%** | **65.2%** | **54.4%** | **59.3%** | **0.846** |
| Decision Tree | 79.3% | 63.1% | 52.8% | 57.5% | 0.828 |
| Random Forest | 80.4% | 67.7% | 50.0% | 57.5% | 0.846 |
| Gradient Boosting | 80.5% | 67.2% | 51.5% | 58.3% | 0.848 |
| Neural Network | 80.5% | 66.9% | 52.6% | 58.9% | 0.843 |

Small differences should not be treated as reliable wins. The neural network row comes from one random seed. In a check with five seeds, its accuracy ranged from 79.9% to 80.5%.

### Final test: Logistic Regression on 1,409 customers

| Accuracy | Precision | Recall | F1 | ROC-AUC |
|---|---|---|---|---|
| 80.6% | 65.7% | 55.9% | 60.4% | 0.842 |

| | Predicted stay | Predicted leave |
|---|---|---|
| **Actually stayed** | 926 | 109 |
| **Actually left** | 165 | 209 |

The model found 209 of 374 churners. For comparison, always predicting "stay" is correct for 73.5% of the test customers.

The model and its settings were not changed in response to this result. If you use the test result to guide further changes, it is no longer an unbiased estimate.

### The effect of the threshold

These are cross-validation results for Logistic Regression:

| Threshold | Precision | Recall | False alarms | Churners missed |
|---|---|---|---|---|
| 0.3 | 54.1% | 76.7% | 972 | 349 |
| 0.5 | 65.2% | 54.4% | 434 | 682 |
| 0.7 | 77.9% | 21.0% | 89 | 1,181 |

A lower threshold finds more churners but raises more false alarms. The right choice depends on business costs. The application uses 0.5.

---

## API reference

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Server status and whether the model is loaded |
| GET | `/options` | Allowed values for each categorical field |
| POST | `/predict` | Probability and yes/no answer for one customer |
| POST | `/analyze` | Prediction, reasons, what-if ideas and tenure curves |
| POST | `/batch` | Scores 1 to 10,000 customers |
| GET | `/sample` | 100 test customers without the churn answer |
| GET | `/report` | The contents of `reports/metrics.json` |

### Example: single prediction

With the API running:

```powershell
$customer = @{
  gender = "Female"; SeniorCitizen = 0; Partner = "No"; Dependents = "No"
  tenure = 2; PhoneService = "Yes"; MultipleLines = "No"
  InternetService = "DSL"; OnlineSecurity = "No"; OnlineBackup = "No"
  DeviceProtection = "No"; TechSupport = "No"; StreamingTV = "No"
  StreamingMovies = "No"; Contract = "Month-to-month"
  PaperlessBilling = "Yes"; PaymentMethod = "Mailed check"
  MonthlyCharges = 90; TotalCharges = 180
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://127.0.0.1:8020/predict" -Method Post -ContentType "application/json" -Body $customer
```

With the model described above, the response is a probability of about 0.237:

```json
{ "churn_probability": 0.237, "will_churn": false }
```

The value is rounded here. `/analyze` accepts the same body and adds `reasons`, `what_if` and `tenure_curves`.

### Batch requests

The body has the form `{"customers": [ {...}, {...} ]}`. Each row is checked separately, so one invalid row does not stop the others. The response contains the `threshold` and one entry per row:

```json
{ "row": 0, "error": null, "churn_probability": 0.237 }
```

An invalid row has an `error` message and a `null` probability. An empty list, or one with more than 10,000 rows, is rejected.

### Errors

Invalid requests to `/predict` and `/analyze` return status **422**. Types are strict: for example, the text `"90"` is not accepted as a number, and unknown fields are rejected.

---

## Dashboard guide

### Predict

- Change any field and the estimate updates automatically.
- Start from one of the made-up example customers.
- See the risk meter, the main score factors, what-if ideas and the tenure chart.
- Save up to six scenarios in the browser and compare them.
- Related fields stay consistent. For example, choosing no internet service locks the internet add-ons.

The risk labels are **display groups chosen for this dashboard**: High is 50% or more, Medium is 30% to under 50%, and Low is under 30%. The model's yes/no threshold is 50%.

### Batch

- Upload a CSV file of up to 5 MB and 10,000 rows, load 100 sample customers or download a template.
- Search, filter, sort and export the results.
- Open a scored customer in the Predict page.

A CSV file needs these 19 columns:

```text
gender, SeniorCitizen, Partner, Dependents, tenure, PhoneService, MultipleLines,
InternetService, OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport,
StreamingTV, StreamingMovies, Contract, PaperlessBilling, PaymentMethod,
MonthlyCharges, TotalCharges
```

The dashboard removes `customerID` and `Churn` from each row before sending it for scoring. Other extra columns cause a row error. The original dataset file can be uploaded as it is. Scores for rows that were used in training do not show how well the model performs on new customers.

### Insights

- Churn rates by contract, tenure, internet service and payment method
- A comparison of all models by metric
- A threshold and profit simulator

The simulator calculates:

```text
net value = churners found × success rate × loss per churner
            − (churners found + false alarms) × cost per offer
```

Its default values (a loss of ₹5,000, an offer cost of ₹200 and a 30% success rate) are **made-up examples**, not business data. It uses cross-validation results from the training data, assumes the same success rate for every churner and does not change the model's threshold.

---

## Limitations

- The data is a public sample. The results may not apply to another company, market or time period.
- About 44% of the churners in the test set were missed at the 50% threshold.
- After `customerID` is removed, the data contains 22 repeated rows, and 7 test rows are identical to a training row.
- No special handling of class imbalance, such as class weights or SMOTE, was tested.
- Hyperparameter tuning was limited, and the probabilities were not checked for calibration.
- Explanations and what-if results are not evidence of cause and effect.
- There are no automated tests yet.
- The API has no authentication or rate limiting. Do not expose it to the internet as it is.
- There is no monitoring for changes in data or model performance.

---

## Troubleshooting

| Problem | What to do |
|---|---|
| `No module named 'churn'` | Run `$env:PYTHONPATH = "src"` in the same terminal, from the project root |
| `py -3.12` is not recognised or finds no Python | Install Python 3.12, then open a new terminal |
| The API fails to start because a file is missing | Check the dataset path, then run `churn.train_final` |
| The Insights page asks you to run `churn.report` | Run `churn.report` |
| The dashboard cannot reach the API | Start the API on port 8020, then select **Retry** |
| A port is already in use | Stop the other program. If you change the API port, also update `vite.config.js` |
| The dashboard shows an old design | Refresh with `Ctrl+F5`. If that does not help, restart `npm run dev` |
| Importing scikit-learn or SciPy fails with a blocked DLL message | A Windows application control policy, such as Smart App Control, may be blocking the file. Check Windows Security or ask your administrator |
| The saved model fails to load after a package upgrade | Install the versions in `requirements.txt`, or train the model again |
