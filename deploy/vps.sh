#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if ! docker compose version >/dev/null 2>&1; then
    echo 'Docker Engine ve Docker Compose eklentisi gerekiyor.' >&2
    exit 1
fi

export BUDEKA_BUILD_SHA
BUDEKA_BUILD_SHA="$(git rev-parse --verify HEAD)"
domain="${BUDEKA_DOMAIN:-budeka.77.216.202.133.sslip.io}"

docker compose config --quiet
docker compose build studio
docker compose run --rm --no-deps studio python3 studio_assets.py --install all --workers 4 --require-full
if ss -tln 2>/dev/null | grep -qE ':(80|443)\b'; then
    docker compose up -d --wait --wait-timeout 120 studio
else
    docker compose up -d --wait --wait-timeout 120
fi
printf 'BUDEKA %s\nHTTPS adresi https://%s/\n' "$BUDEKA_BUILD_SHA" "$domain"
