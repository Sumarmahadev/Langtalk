# Langtalk in ONE container, for Render (free plan).
# Build context = the project root.

# ---- 1. build the React website ----
FROM node:20-alpine AS build
WORKDIR /app
COPY lang/package*.json ./
RUN npm ci || npm install
COPY lang/ .
# optional TURN server (add these as environment variables on Render)
ARG VITE_TURN_URL=""
ARG VITE_TURN_USER=""
ARG VITE_TURN_PASS=""
ENV VITE_TURN_URL=$VITE_TURN_URL VITE_TURN_USER=$VITE_TURN_USER VITE_TURN_PASS=$VITE_TURN_PASS
RUN npm run build

# ---- 2. the API + the website ----
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/ .
COPY --from=build /app/dist ./static

RUN useradd --create-home appuser && chown -R appuser /app
USER appuser

# Render tells us which port to use in $PORT
CMD ["sh", "-c", "uvicorn server:root --host 0.0.0.0 --port ${PORT:-8000}"]