FROM node:22-bookworm-slim AS vendor
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prepare_studio_pro.py ./
COPY vendor/entry.js vendor/pro-entry.js vendor/
RUN python3 prepare_studio_pro.py

FROM ubuntu:24.04 AS libredwg
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates curl pkg-config python3 \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL https://github.com/LibreDWG/libredwg/releases/download/0.15/libredwg-0.15.tar.gz -o /tmp/libredwg.tar.gz \
    && tar -xzf /tmp/libredwg.tar.gz -C /tmp \
    && cd /tmp/libredwg-0.15 \
    && ./configure --disable-bindings --disable-shared --enable-static --prefix=/opt/libredwg \
    && make -C src -j"$(nproc)" \
    && make -C programs dwg2dxf -j"$(nproc)" \
    && install -d /opt/libredwg/bin \
    && ./libtool --mode=install install -m 0755 programs/dwg2dxf /opt/libredwg/bin/dwg2dxf \
    && rm -rf /tmp/libredwg*

FROM ubuntu:24.04
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    BUDEKA_DB_PATH=/var/lib/budeka/projects.sqlite3 \
    BUDEKA_ASSET_CACHE=/var/lib/budeka/assets
RUN apt-get update && apt-get install -y --no-install-recommends \
    blender ca-certificates python3 python3-numpy \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 budeka \
    && useradd --uid 10001 --gid budeka --no-create-home --home-dir /tmp budeka \
    && install -d -m 0750 -o budeka -g budeka /var/lib/budeka /var/lib/budeka/assets
ARG BUDEKA_BUILD_SHA=local
LABEL org.opencontainers.image.revision=$BUDEKA_BUILD_SHA
ENV BUDEKA_RELEASE=$BUDEKA_BUILD_SHA
WORKDIR /app
COPY package.json package-lock.json prepare_studio_pro.py serve_budeka.py studio_assets.py studio_cycles.py studio_cycles_worker.py index.html manifest.webmanifest sw.js ./
COPY src/ src/
COPY assets/ assets/
COPY backend/server.py backend/server.py
COPY --from=vendor /app/vendor/ vendor/
COPY --from=libredwg /opt/libredwg/bin/dwg2dxf /usr/local/bin/dwg2dxf
USER budeka
EXPOSE 8765
CMD ["python3", "serve_budeka.py", "--bind", "0.0.0.0", "--no-browser"]
