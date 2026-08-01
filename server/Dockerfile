# `pg` is pure JS with no native bindings, so no build toolchain (python3/
# make/g++) is needed anymore — that stage existed only to compile
# better-sqlite3 from source.
FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY migrations ./migrations

ENV PORT=3000 \
    HOST=0.0.0.0

EXPOSE 3000

# Apply pending schema migrations, seed demo data on an empty database, then start the API.
CMD ["sh", "-c", "npm run migrate && node src/scripts/seed-if-empty.js && node src/index.js"]
