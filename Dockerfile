# Step 1: build the React website
FROM node:24-slim AS website
WORKDIR /site
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/index.html frontend/vite.config.js ./
COPY frontend/src ./src
RUN npm run build

# Step 2: the Python server
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONPATH=/app/src PYTHONUNBUFFERED=1

COPY requirements-deploy.txt .
RUN pip install --no-cache-dir -r requirements-deploy.txt

COPY src ./src
COPY backend ./backend
COPY data/raw ./data/raw
COPY reports/metrics.json ./reports/metrics.json
COPY --from=website /site/dist ./frontend/dist

# The model file is not stored in Git, so train it while building the image
RUN python -m churn.train_final

# Do not run the server as the administrator (root) user
RUN useradd --create-home appuser
USER appuser

# The hosting service sets PORT. 10000 is used when it is not set.
EXPOSE 10000
CMD ["sh", "-c", "uvicorn backend.web:app --host 0.0.0.0 --port ${PORT:-10000}"]
