# RailWorld Europe 9.4 – platform-API (accounts, licenties, saves, beheer, live hub). Build-context: <release>/backend (install.sh kopieert dit bestand daarheen als Dockerfile)
FROM node:22-alpine
WORKDIR /app/platform-server
COPY platform-server/package.json platform-server/package-lock.json ./
# optioneel: eigen CA-certificaat voor een bedrijfsproxy (docker build --secret id=ca,src=ca.crt); zonder secret gewoon npm ci
RUN --mount=type=secret,id=ca,required=false sh -c 'if [ -s /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca npm_config_cafile=/run/secrets/ca; fi; npm ci --omit=dev --no-audit --no-fund && npm cache clean --force'
COPY platform-server/src ./src
COPY platform-server/migrations ./migrations
COPY server/hub /app/server/hub
COPY src/live/wmo.js /app/src/live/wmo.js
RUN mkdir -p /var/lib/railworld && chown node:node /var/lib/railworld
USER node
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8095
EXPOSE 8095
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 CMD wget -qO- http://127.0.0.1:8095/api/health >/dev/null || exit 1
CMD ["node", "src/main.mjs"]
