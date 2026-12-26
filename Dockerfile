# Builds the site and puts it into an image with nothing but the files and the program
# that serves them. Gitea builds this, see .gitea/workflows. To try it by hand, make an
# empty folder `previous` first.
#
# Keep Go current: its standard library is part of the program, so this version is
# what a scanner reports.
FROM node:24.24.0-trixie-slim AS node

FROM golang:1.27.5-trixie AS build
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm
WORKDIR /src
COPY go.mod go.sum package.json package-lock.json ./
RUN go mod download && npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# Files that are the same in both sites are only kept once.
RUN ./build.sh \
 && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /host ./cmd/host \
 && mkdir -p previous/assets && for file in dist/assets/*; do rm -f "previous/assets/${file##*/}"; done

FROM scratch
COPY --from=build /host /host
COPY --from=build /src/previous /previous
COPY --from=build /src/dist /site
USER 1000:1000
EXPOSE 8080
ENTRYPOINT ["/host", "-dir", "/site", "-previous", "/previous"]
