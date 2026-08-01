# `pg` is pure JS with no native bindings, so no build toolchain (python3/
# make/g++) is needed anymore — that stage existed only to compile
# better-sqlite3 from source.
FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

ENV PORT=3000 \
    HOST=0.0.0.0

EXPOSE 3000

# Seed demo data on first boot of the volume, then start the API.
CMD ["sh", "-c", "node src/scripts/seed-if-empty.js && node src/index.js"]
