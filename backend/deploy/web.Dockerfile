# Langtalk web: builds the React app, then serves it with Caddy.
# Caddy also forwards /api/* (including the WebSocket) to the backend,
# and gets a free HTTPS certificate by itself when SITE_ADDRESS is a domain.

# ---- 1. build the frontend ----
FROM node:20-alpine AS build
WORKDIR /app
COPY lang/package*.json ./
RUN npm ci || npm install
COPY lang/ .
# optional TURN server, set in the root .env
ARG VITE_TURN_URL=""
ARG VITE_TURN_USER=""
ARG VITE_TURN_PASS=""
ENV VITE_TURN_URL=$VITE_TURN_URL VITE_TURN_USER=$VITE_TURN_USER VITE_TURN_PASS=$VITE_TURN_PASS
RUN npm run build

# ---- 2. serve it ----
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv