# CrewLink — Telegram Mini App + bot. Node 24 (built-in node:sqlite, no native build).
FROM node:24-alpine

WORKDIR /app

# Install deps first for layer caching.
COPY package*.json ./
RUN npm ci --omit=dev

# App source.
COPY . .

# SQLite lives here; mount a volume to persist across deploys.
RUN mkdir -p /app/data
ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
