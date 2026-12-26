# homelab.thanaspapa.com

My homelab, taken apart, for anyone. One drawing shows all of it, live: two old laptops at the bottom, a layer of colored
acrylic for each kind of program above them, and a block for each pod. Cloudflare is a cloud on top, Tailscale is the dark plate below, and my PC
stands next to it, because that's where all of it is decided. Three of the blocks are only there for visitors, who can pull
them out, release a broken version, or change the cluster behind Git's back, and watch Kubernetes and Argo CD put it right.

The page is static. A small Go program builds it from `content/` and `web/`, and Cloudflare hands it out. Everything that
moves comes from [`keyhole`](https://git.thanaspapa.com/thanas-papa/keyhole), which runs at home, knows how the homelab is and
passes on what visitors wish. Without it, the page still says what everything is, and that the homelab isn't answering.

| | |
|---|---|
| `content/` | What the page says about each part, the laptops, what isn't at home, how requests get in, what the lines from the logs say, the switches and what went wrong, and `routes.json` |
| `web/pages/` | The page, one file for each chapter |
| `web/look/` | CSS, one file for each chapter |
| `web/chapters/` | What a chapter does, in TypeScript, without a framework |
| `web/model/` | The drawing, on a canvas, without a library |
| `web/art/` | Pictures, and the logos of what runs in the homelab |
| `web/live/` | What keyhole says, and what follows from it. None of it needs a browser. |
| `web/checks/` | Uses the page in a browser, like a visitor would |
| `protocol/` | What keyhole says, copied from its repo |
| `dev/` | A copy of the homelab in Docker, and what to try on it |
| `docs/` | The design, the plan, and where everything runs |

## See it locally

You need Go 1.27, Node 22.18 or newer, and keyhole's repo. On my computer that's in `../../Gitea/keyhole`. If yours is
somewhere else, put its folder into `KEYHOLE`.

```bash
npm ci --ignore-scripts                      # TypeScript to check the scripts, Wrangler to put the page online
./build.sh                                   # runs the tests, writes dist/
go run ./cmd/pretend                         # in keyhole's repo: a made-up homelab
go run ./cmd/site serve -keyhole http://localhost:8082 -lamps http://localhost:8083     # http://localhost:8080
```

`site serve` builds the page again for every visit, so changes are there after a reload. The made-up homelab can also be
`degraded`, `stale` or `unknown`: `go run ./cmd/pretend degraded`.

## Checks

```bash
node web/checks/run.mjs                      # all of them, in Firefox, in about a minute
node web/checks/run.mjs press drawing        # some of them
CHROMIUM=/path/to/chromium node web/checks/run.mjs
```

They start their own homelabs and browsers. `PICTURES` is a folder for screenshots.

`dev/copy.sh up` goes further. It sets up two k3s machines in Docker with the names that the laptops have, and lets Argo CD
install the glovebox, the rights and the guards from the homelab repo. What visitors do there happens on a real
Kubernetes. The page is next to that, like online, and Cloudflare's own program for trying things out serves it. `HOMELAB` is
the folder of the homelab repo if it isn't `../homelab`, and what counts in all three repos is what's committed. The first
time takes longer, because Docker has to fetch the images.

```bash
dev/copy.sh up                               # http://homelab.localhost:8089, after about three minutes
dev/fence.sh                                 # tries everything that glove must not be able to do
node dev/guards.mjs                          # shows the guards all 64 manifests that visitors can make
node dev/visit.mjs one all new bad drift     # breaks the three in a browser, and prints what the page told
dev/copy.sh down
```

## Change something

- **What the page says:** `content/*.yaml`. Each file explains its fields at the top. A mistake stops the build and says
  what's wrong.
- **Who may talk to whom:** `cmd/routes` works it out from the network rules of the cluster. How is written at the top of its
  `main.go`.
- **A new part in the drawing:** add it to `content/parts.yaml`, give it a place in `web/model/plans.ts`, and a logo as
  [`web/art/logos`](web/art/logos/README.md) says. If its namespace is new, `protocol/parts.txt` and
  `internal/panel/names.go` in keyhole's repo have to know it, or it stays "another project".
- **What a line from the logs says:** `content/lines.yaml`. Which kinds get out at all, and which parts of them, is up to
  `internal/journal` in keyhole's repo, and its list is copied to `protocol/lines.json`. A kind without a sentence stops the
  build.
- **The stops of a request:** `content/ways.yaml`. A way that the network rules don't allow stops the build.
- **What the page plays while the homelab is off:** `node dev/record.mjs one all` breaks the three and writes down what
  happens, and `node dev/record.mjs log` only takes the newest lines from the logs. At the top of the file is how to do that
  with the real homelab.
- **The icon, the preview and the picture for whoever doesn't allow JavaScript:** `node web/art/draw.mjs` takes them again.

Some of my projects aren't shown on purpose. They're counted, but their names must not get into this repo.

## Put it online

```bash
git push
```

Cloudflare builds every push to `main` with `./build.sh`, and puts `dist/` online if all of the tests pass.
[`wrangler.jsonc`](wrangler.jsonc) says under which address. There's no program of mine at Cloudflare, only files.

Keyhole and the three programs that visitors may break run at home, and get there from other repos.
[docs/going-online.md](docs/going-online.md) says what comes from where, what to look at after a change, and how to take it
back.
