FROM node:22-bookworm-slim AS build
WORKDIR /app/studio
COPY studio/package*.json ./
RUN npm ci
COPY studio/ .
RUN npm run build && npm prune --omit=dev

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt requirements-voice.txt ./
ARG VOICE=0
RUN pip install --no-cache-dir -r requirements.txt && if [ "$VOICE" = 1 ]; then pip install --no-cache-dir -r requirements-voice.txt; fi
COPY backend ./backend
COPY --from=build /app/studio/dist ./studio/dist
# Only the runner needs Node packages after the UI is compiled.
COPY --from=build /app/studio/node_modules/@jitl ./studio/node_modules/@jitl
COPY --from=build /app/studio/node_modules/quickjs-emscripten ./studio/node_modules/quickjs-emscripten
COPY --from=build /app/studio/node_modules/quickjs-emscripten-core ./studio/node_modules/quickjs-emscripten-core
COPY studio/runner.mjs ./studio/runner.mjs
RUN useradd --create-home --uid 10001 studio && mkdir /data && chown studio /data
USER studio
ENV LOCAL_SQLITE_URL=sqlite:////data/verbalyze.sqlite
EXPOSE 8000
CMD ["sh","-c","exec python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
