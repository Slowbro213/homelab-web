# homelab.thanaspapa.com

The control panel of my homelab, for anyone. It shows two old laptops at work, and has a red button that really breaks
something: visitors delete pods, release a broken version, or change the cluster behind Git's back, and watch Kubernetes
and Argo CD put it right.

The page is static. A small Go program builds it from `content/` and `web/`, and everything that moves comes from
[`keyhole`](https://git.thanaspapa.com/thanas-papa/keyhole), which knows how the homelab is and passes on what visitors
wish. Without it, the page still says what everything is, and that the homelab isn't answering.

| | |
|---|---|
| `content/` | What the page says about each part, the laptops, the switches and past incidents, and `routes.json` |
| `web/pages/` | The page, one file for each instrument |
| `web/look/` | CSS, one file for each instrument |
| `web/panel/` | TypeScript, without a framework. What can be tested without a browser is in files of its own. |
| `web/checks/` | Uses the page in a browser, like a visitor would |
| `protocol/` | What keyhole says, copied from its repo |
| `dev/` | A copy of the homelab in Docker, and what to try on it |
| `docs/` | The design, the plan, and how to put it online |

## See it locally

You need Go 1.27, Node 22.18 or newer, and the `keyhole` repo next to this one.

```bash
npm ci --ignore-scripts                      # TypeScript, to check the scripts
./build.sh                                   # runs the tests, writes dist/
go run ./cmd/pretend                         # in keyhole's repo: a made-up homelab
go run ./cmd/site serve -keyhole http://localhost:8082 -lamps http://localhost:8083     # http://localhost:8080
```

`site serve` builds the page again for every visit, so changes are there after a reload. The made-up homelab can also be
`degraded`, `stale` or `unknown`: `go run ./cmd/pretend degraded`.

## Checks

```bash
node web/checks/run.mjs                      # all of them, in Firefox, in about a minute
node web/checks/run.mjs press map            # some of them
CHROMIUM=/path/to/chromium node web/checks/run.mjs
```

They start their own homelabs and browsers. `KEYHOLE` is the folder of keyhole's repo if it isn't `../keyhole`, and
`PICTURES` is a folder for screenshots.

`dev/copy.sh up` goes further. It sets up two k3s machines in Docker with the names that the laptops have, and lets Argo CD
install the glovebox, the rights and the guards from the homelab repo. What visitors do there happens on a real
Kubernetes. `KEYHOLE` and `HOMELAB` are the folders of the two repos, and it uses what's committed in them. The first time
takes longer, because Docker has to fetch the images.

```bash
dev/copy.sh up                               # http://homelab.localhost:8088, after about three minutes
dev/fence.sh                                 # tries everything that the button's program must not be able to do
node dev/guards.mjs                          # shows the guards all 64 manifests that visitors can make
node dev/visit.mjs one all new bad drift     # presses the button in a browser, and prints what the page told
dev/copy.sh down
```

## Change something

- **What the page says:** `content/*.yaml`. Each file explains its fields at the top. A mistake stops the build and says
  what's wrong.
- **The lines on the map:** `cmd/routes` works them out from the network rules of the cluster. How is written at the top of
  its `main.go`.
- **A new part on the map:** add it to `content/parts.yaml`. If its namespace is new, `protocol/parts.txt` and
  `internal/panel/names.go` in keyhole's repo have to know it, or it stays "another project".
- **What the button plays while the homelab is off:** `node dev/record.mjs one all` presses the button and writes down what
  happens. At the top of the file is how to do that with the real homelab.
- **The icon and the preview picture:** `node web/art/draw.mjs` draws them again.

Some of my projects aren't shown on purpose. They're counted, but their names must not get into this repo.

## Put it online

```bash
git push gitea main
```

The [workflow](.gitea/workflows/build-and-scan.yaml) tests it, builds an image, scans it, and moves the tag `main`. Argo CD
puts that online within a few minutes. For the first time there's more to do: [docs/going-online.md](docs/going-online.md).
