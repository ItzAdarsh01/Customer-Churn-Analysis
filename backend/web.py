"""The deployed app: one server for both the website and the API.

The website calls "/api/...". On your computer, Vite forwards those calls to
backend/main.py. On a live server there is no Vite, so this file does that job:
the API is placed under /api and the built website is served at /.

Build the website first:  cd frontend && npm run build
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from backend.main import app as api, lifespan as api_lifespan
from churn.data import PROJECT_DIR

WEBSITE_DIR = PROJECT_DIR / "frontend" / "dist"


@asynccontextmanager
async def lifespan(site):
    # A mounted app does not run its own startup, so run it from here
    async with api_lifespan(api):
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/api", api)
# Mounted last, so that /api is matched first
app.mount("/", StaticFiles(directory=WEBSITE_DIR, html=True), name="website")
