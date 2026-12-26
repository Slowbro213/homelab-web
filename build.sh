#!/usr/bin/env bash
# Tests everything that needs no browser, and builds the site into dist/.
set -euo pipefail
cd "$(dirname "$0")"

npm run --silent types
npm test --silent
go vet ./...
go test ./...
go run ./cmd/site build -out dist
