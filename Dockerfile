# The result is the same for all platforms, so it needs no emulation.
FROM --platform=$BUILDPLATFORM node:26-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim AS python
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project

FROM python:3.15-slim-bookworm
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --uid 10001 --create-home app \
  && install --directory --owner=app --group=app /data
WORKDIR /app
COPY --from=python /app/.venv /app/.venv
COPY main.py LICENSE-CODE ./
COPY uh/ ./uh/
COPY --from=web /web/dist ./web/dist
ARG UH_VERSION=""
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 UH_VERSION=$UH_VERSION
USER app
VOLUME /data
EXPOSE 8765
HEALTHCHECK --interval=30s --start-period=60s CMD ["python", "-m", "uh.health"]
CMD ["python", "main.py", "serve-hosted"]
