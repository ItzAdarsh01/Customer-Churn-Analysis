"""Web API for churn prediction."""

import json
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from churn.data import clean_data, load_data, split_data
from churn.features import split_features_target
from churn.insights import average_inputs, explain, probabilities, tenure_curves, what_if
from churn.predict import (
    ALL_FEATURES, EXAMPLE_CUSTOMER, allowed_values, find_problems, load_model, predict_churn,
)
from churn.report import REPORT_FILE
from churn.train_final import THRESHOLD

MAX_BATCH_ROWS = 10_000


class Customer(BaseModel):
    """The shape of the data that a request must send."""

    model_config = ConfigDict(
        strict=True,  # no silent conversion, such as the text "90" into a number
        extra="forbid",  # reject unknown fields
        json_schema_extra={"examples": [EXAMPLE_CUSTOMER]},
    )

    tenure: int = Field(ge=0)  # ge = greater than or equal to
    MonthlyCharges: float = Field(ge=0, allow_inf_nan=False)
    TotalCharges: float = Field(ge=0, allow_inf_nan=False)
    SeniorCitizen: int
    gender: str
    Partner: str
    Dependents: str
    PhoneService: str
    MultipleLines: str
    InternetService: str
    OnlineSecurity: str
    OnlineBackup: str
    DeviceProtection: str
    TechSupport: str
    StreamingTV: str
    StreamingMovies: str
    Contract: str
    PaperlessBilling: str
    PaymentMethod: str


class Prediction(BaseModel):
    """The shape of the answer."""

    churn_probability: float
    will_churn: bool


class Batch(BaseModel):
    """Many customers at once. Each row is checked separately."""

    customers: list[dict] = Field(min_length=1, max_length=MAX_BATCH_ROWS)


state = {}


@asynccontextmanager
async def lifespan(app):
    state["model"] = load_model()  # load once, when the server starts
    train, test = split_data(clean_data(load_data()))
    state["average"] = average_inputs(state["model"], split_features_target(train)[0])
    # a few test customers, without the answer, for trying the batch page
    state["sample"] = test[ALL_FEATURES].head(100).to_dict("records")
    yield
    state.clear()


app = FastAPI(title="Customer Churn API", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def validation_error(request, error):
    """Say which field is wrong, without sending the received value back.

    Sending it back crashes the server for values such as NaN, which cannot be
    written as standard JSON.
    """
    detail = [{"field": str(e["loc"][-1]), "message": e["msg"]} for e in error.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.get("/health")
def health():
    """Is the server running and the model loaded?"""
    return {"status": "ok", "model_loaded": "model" in state}


@app.get("/options")
def options():
    """Allowed values for each category, for the dropdowns in the website."""
    return allowed_values(state["model"])


@app.post("/predict", response_model=Prediction)
def predict(customer: Customer):
    try:
        # predict_churn also checks that every category is an allowed value
        return predict_churn(customer.model_dump(), state["model"])
    except ValueError as error:
        # 422 = the request was understood, but its data is not valid
        raise HTTPException(status_code=422, detail=str(error))


@app.post("/analyze")
def analyze(customer: Customer):
    """The prediction, the reasons, what-if ideas and the tenure curves."""
    data, model = customer.model_dump(), state["model"]
    try:
        prediction = predict_churn(data, model)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return {
        **prediction,
        "reasons": explain(data, model, state["average"]),
        "what_if": what_if(data, model),
        "tenure_curves": tenure_curves(data, model),
    }


@app.post("/batch")
def batch(request: Batch):
    model = state["model"]
    results, good_rows, good_positions = [], [], []
    for position, row in enumerate(request.customers):
        problems = find_problems(row, model)
        results.append({"row": position, "error": "; ".join(problems) or None, "churn_probability": None})
        if not problems:
            good_rows.append(row)
            good_positions.append(position)

    if good_rows:
        for position, p in zip(good_positions, probabilities(good_rows, model)):
            results[position]["churn_probability"] = float(p)
    return {"threshold": THRESHOLD, "results": results}


@app.get("/sample")
def sample():
    return state["sample"]


@app.get("/report")
def report():
    """Numbers for the Insights page, made by:  python -m churn.report"""
    if not REPORT_FILE.exists():
        raise HTTPException(status_code=404, detail="Run: python -m churn.report")
    return json.loads(REPORT_FILE.read_text(encoding="utf-8"))
