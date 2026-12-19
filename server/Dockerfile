# syntax=docker/dockerfile:1

# bcrypt ships prebuilt musl binaries, so no compiler toolchain is needed.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=8000
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .

USER node
EXPOSE 8000

# busybox wget ships with Alpine; 127.0.0.1 avoids IPv6 resolution surprises.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:${PORT}/health || exit 1

# Migrations are a separate one-off step: `node db/migrate.js` (see docker-compose.yml).
# server.js handles SIGTERM/SIGINT for graceful shutdown; compose adds `init: true` for PID 1 signal handling.
CMD ["node", "server.js"]
