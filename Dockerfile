# syntax=docker/dockerfile:1

# ---------- Stage 1: build (has devDependencies + TypeScript) ----------
FROM node:22-slim AS build
WORKDIR /app

# Copy ONLY the dependency files first. Docker caches each step, so
# "npm ci" is skipped on later builds unless these two files change.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build            # tsc: src/*.ts  ->  dist/*.js

# ---------- Stage 2: runtime (small, production dependencies only) ----------
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY migrations ./migrations

# Do not run as root inside the container.
USER node

EXPOSE 3000

# Exec form (a JSON list) makes node PID 1, so it receives SIGTERM directly
# and our graceful-shutdown code runs. "npm start" would swallow the signal.
CMD ["node", "dist/server.js"]