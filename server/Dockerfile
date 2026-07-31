# --- deps stage: better-sqlite3 v13 ships no prebuilt binaries, so it must
# be compiled (node-gyp needs python3/make/g++). Same glibc in both stages,
# so the compiled .node binary is copied straight into the slim runtime.
FROM node:22-slim AS deps

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

# --- runtime stage ---
FROM node:22-slim

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY src ./src

ENV PORT=3000 \
    HOST=0.0.0.0

EXPOSE 3000

# Seed demo data on first boot of the volume, then start the API.
CMD ["sh", "-c", "node src/scripts/seed-if-empty.js && node src/index.js"]
