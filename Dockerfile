FROM node:22-bookworm-slim AS vendor
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prepare_studio_pro.py ./
COPY vendor/entry.js vendor/pro-entry.js vendor/
RUN python3 prepare_studio_pro.py

FROM ubuntu:24.04
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    BUDEKA_DB_PATH=/var/lib/budeka/projects.sqlite3 \
    BUDEKA_ASSET_CACHE=/var/lib/budeka/assets
RUN apt-get update && apt-get install -y --no-install-recommends \
    blender ca-certificates libredwg-tools python3 python3-numpy \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 budeka \
    && useradd --uid 10001 --gid budeka --no-create-home --home-dir /tmp budeka \
    && install -d -m 0750 -o budeka -g budeka /var/lib/budeka /var/lib/budeka/assets
ARG BUDEKA_BUILD_SHA=local
LABEL org.opencontainers.image.revision=$BUDEKA_BUILD_SHA
ENV BUDEKA_RELEASE=$BUDEKA_BUILD_SHA
WORKDIR /app
COPY package.json package-lock.json prepare_studio_pro.py serve_budeka.py studio_assets.py studio_cycles.py studio_cycles_worker.py index.html ./
COPY src/ src/
COPY assets/ assets/
COPY backend/server.py backend/server.py
COPY --from=vendor /app/vendor/ vendor/
USER budeka
EXPOSE 8765
CMD ["python3", "serve_budeka.py", "--bind", "0.0.0.0", "--no-browser"]
