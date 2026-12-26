#!/usr/bin/env bash
# Puts what's committed on http://localhost:8080, with a made-up homelab behind it, and keeps
# it there. On my computer, `tailscale serve` passes that address on to my own devices, so I
# can try the page on my phone before it goes online. `dev/preview.sh down` stops it.
set -euo pipefail
cd "$(dirname "$0")/.."
keyhole=${KEYHOLE:-../../Gitea/keyhole} at=${XDG_DATA_HOME:-$HOME/.local/share}/homelab-preview
units=(homelab-preview-site homelab-preview-pretend)
if [[ ${1:-} == down ]]; then systemctl --user stop "${units[@]}"; exit; fi

mkdir -p "$at"
new=$(mktemp -d "$at/new.XXXXXX")
trap 'rm -rf "$new"' EXIT
git archive HEAD | tar -x -C "$new"
(cd "$new" && go run ./cmd/site build -out "$new/dist" && go build -o "$at/site.new" ./cmd/site)
(cd "$keyhole" && go build -o "$at/pretend.new" ./cmd/pretend)
rm -rf "$at/dist.old"
[[ -d $at/dist ]] && mv "$at/dist" "$at/dist.old"
mv "$new/dist" "$at/dist"

run() {
  local unit=homelab-preview-$1
  systemctl --user stop "$unit" 2>/dev/null || true
  mv "$at/$1.new" "$at/$1"
  systemd-run --user --quiet --collect --unit="$unit" --property=Restart=on-failure --property=RestartSec=1 --working-directory="$at" "$at/$1" "${@:2}"
}
# The homelab only starts again if it has changed, because it takes a while to look at itself.
if systemctl --user -q is-active homelab-preview-pretend && cmp -s "$at/pretend" "$at/pretend.new"; then rm "$at/pretend.new"; else run pretend; fi
run site serve -dir dist -addr localhost:8080 -keyhole http://localhost:8082 -lamps http://localhost:8083
for _ in {1..50}; do curl -sf -o /dev/null http://localhost:8080/ && break; sleep 0.1; done
curl -s -o /dev/null -w "http://localhost:8080/ says %{http_code}\n" http://localhost:8080/
