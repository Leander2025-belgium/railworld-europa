# RailWorld Europe 9.7 – multiplayer-alpha (WebSocket-sessieserver). Build-context: <release>/multiplayer
# (stage_release kopieert multiplayer-server/ en data/trains.json daarheen). Wordt alleen gebouwd en gestart via
# /srv/railworld/scripts/multiplayer.sh – standaard draait deze dienst NIET.
FROM node:22-alpine
WORKDIR /app/multiplayer-server
COPY multiplayer-server/package.json multiplayer-server/package-lock.json ./
RUN --mount=type=secret,id=ca,required=false sh -c 'if [ -s /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca npm_config_cafile=/run/secrets/ca; fi; npm ci --omit=dev --no-audit --no-fund && npm cache clean --force'
COPY multiplayer-server/src ./src
COPY data/trains.json /app/data/trains.json
USER node
ENV NODE_ENV=production MP_HOST=0.0.0.0 MP_PORT=8096 MP_TRAINS=/app/data/trains.json
EXPOSE 8096
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO- http://127.0.0.1:8096/health >/dev/null || exit 1
CMD ["node", "src/main.mjs"]
