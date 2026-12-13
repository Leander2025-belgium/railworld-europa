# RailWorld Europe 9.2 – wereldserver + Control Center + RailWorld API Hub (/api/v1)
# Doelen:  docker build -t railworld .                 → volledig: spel + hub (standaard)
#          docker build --target hub -t railworld-hub . → alleen de API Hub (klein image, spel elders gehost)
FROM node:22-alpine AS base
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 NODE_ENV=production RW_DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:${PORT}/api/v1/health >/dev/null || exit 1

FROM base AS hub
COPY package.json server.mjs ./
COPY server ./server
COPY src/live ./src/live
USER node
CMD ["node", "server.mjs"]

FROM base AS full
COPY . .
USER node
CMD ["node", "server.mjs"]
