# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`homelab.thanaspapa.com`: one static page that shows the owner's homelab live, as a drawing that comes apart while one reads.
A sheet is a layer, a block is a pod, and visitors can really break the three in the glass box. The page is only half of it.
The other half is [`keyhole`](https://git.thanaspapa.com/thanas-papa/keyhole), whose three programs tell the page how the
homelab is (`lookout`), do what visitors wish (`glove`), and stand between both and the visitors (`keyhole`). The rights and
fences around them are in the homelab repo.

The design is in `docs/superpowers/specs/2026-12-26-taken-apart-design.md`, with what was left out on purpose. The document of
the day before is about an earlier look, and still right about keyhole. How it gets online is in the README and in
`docs/going-online.md`. **A push to `main` on GitHub puts it online**, so ask before pushing.

## Commands

```bash
npm ci --ignore-scripts          # once: TypeScript, Node's types and Wrangler
./build.sh                       # types, all tests without a browser, and dist/
node --test --test-name-pattern "no stream" web/live/connection.test.ts
go test ./internal/pages -run TestWide

(cd ../../Gitea/keyhole && go run ./cmd/pretend)          # a made-up homelab, or: pretend degraded|stale|unknown
go run ./cmd/site serve -keyhole http://localhost:8082 -lamps http://localhost:8083

node web/checks/run.mjs          # ten checks in Firefox, or only: run.mjs press drawing
CHROMIUM=/path node web/checks/run.mjs
dev/preview.sh                           # what's committed, on localhost:8080, until: preview.sh down
```

The checks and scripts look for keyhole's repo in `../../Gitea/keyhole`, and for the homelab's in `../homelab`. `KEYHOLE` and
`HOMELAB` change that.

- After a change to the page, run the browser checks. They aren't part of `build.sh`.
- After a change that has to do with the cluster, use `dev/copy.sh` (Docker, about 4 GB of memory). It installs what's
  **committed** in this repo, in `$KEYHOLE` and in `$HOMELAB`. Then `dev/fence.sh` tries everything that glove must not be
  able to do, `dev/guards.mjs` shows the guards all 64 manifests, and `dev/visit.mjs` breaks the three in a browser.
- Never develop or run checks against the real keyhole. `dev/record.mjs` is made for it, but it really breaks something.

## Rules

- **Three of the owner's projects are never named,** in the site, the code, a test or a commit message. They count in the
  totals and appear as "another project". Lookout does that for its answers. If a part is missing in the drawing, don't add
  it without asking.
- **Lines from the logs are real ones.** Only the made-up homelab has made-up lines, and then the page says so. Read the ones in
  `web/live/lines.json` before they go online.
- **Nothing that isn't checked goes on the page.** Every number and claim in `content/` and `web/pages/` comes from the
  homelab's repo, its notes or a measurement. If you can't find where one comes from, ask.
- **A reading is never shown as current when it isn't.** `null` means that nobody knows, and isn't 0. After five minutes the
  blocks are only empty outlines (`tooOld` in `connection.ts`). A recording is always called one.
- About the owner's PC, phone and private network, the page only says what it says now: no names of devices, no addresses and
  no specs, because the owner hasn't published them. Keyhole can't see any of it, and the page says so.
- Copy sounds like the owner's own notes: whole sentences that also say why, plain words, American spelling, and honest about
  limits. After rewriting a text, compare every fact in it with the original. No dashes between parts of a sentence, and no
  favorite word on every line.
- Comments: plain words, short sentences.

## What means what

Round is cachyos and square is tux. Higher is more memory. That's also true for a block with a logo: the plate under it is round
or square, and the logo is as high as the memory. Each color belongs to one layer, and so does each shape: a ship, a drawer, an
eye, gears, a browser window, a ticket, a doormat. Yellow is there for visitors, dark is only in the private network, and red is
trouble and nothing else. White dots are questions, yellow ones wishes, black ones changes, and a slip of paper
is a line from the logs. That's the same in the drawing and in the text, so don't use one of them for something else.

## How it's put together

- `internal/pages` turns `content/` and `web/` into files in memory, and `cmd/site` writes or serves them. Online, Cloudflare
  hands out `dist/` as `wrangler.jsonc` says, and `internal/hosting` answers the way Cloudflare does. A mistake in `content/`
  stops the build. So does a part without a text, or a text without a part, by the list in `protocol/parts.txt`.
- In the drawing, `shapes.ts` has what each layer is cut into, `plans.ts` where each part stands on it, and `logos.ts` makes
  blocks out of the logos in `web/art/logos`, which the page also shows next to the names. A new part needs a plan and a logo.
  The same shapes as small icons are in `web/pages/sheets.html`, and whoever changes one has to change the other.
- `content/ways.yaml` has the stops of the requests that visitors can follow. `chapters/journey.ts` moves the dot, and
  `chapters/request.ts` sends the real request. `data-wake` on `<html>` is only filled in by `site serve`, so that nobody wakes a
  real app while working on this.
- The page is at Cloudflare, and everything it asks is at home: keyhole, and `/lamp` at keyhole's address, where the three in
  the glass box answer. Only `/cdn-cgi/trace` is at the page's own address.
- `protocol/` is a copy from keyhole's repo. After a change there, copy it again. Both sides have to agree on `v`.
- `content/lines.yaml` says what the lines from the logs mean, one entry for each kind in `protocol/lines.json`.
  `web/live/lines.ts` makes sentences out of them, `chapters/kinds.ts` shows one in a list, and `chapters/reader.ts` is the card
  with the original. A line only has what keyhole's list lets out, and `null` in it is a gap that's shown as one.
- `content/routes.json` is made by `cmd/routes` from the cluster's network rules. Don't edit it.
- **`web/live/`** is what keyhole says and what follows from it. `homelab.ts` has all of it for the others. **`web/model/`** is
  the drawing: `scenes.ts` says where everything is in each scene, and the rest draws it. **`web/chapters/`** is what has to do
  with the page. `stage.ts` has the canvas, and knows which chapter is on the screen by its `data-scene`.
- A chapter is `web/pages/x.html`, `web/look/x.css` and `web/chapters/x.ts`, and the last one exports `begin(homelab, stage)`.
- What can be worked out without a browser doesn't import `dom.ts`, and has tests.
- The stage only draws when something has changed. Whoever changes something calls `stage.wake()`.
- "Wide" is one media query, for screens and for phones held sideways. It's in `dom.ts` and in the CSS, and a test compares
  them.
- Node drops the types itself, so only syntax that it can drop is allowed (`erasableSyntaxOnly`), and imports end in `.ts`.
- The security policy in `web/_headers` forbids inline scripts and `style` attributes. Setting a style from a script is fine.
  A new address to fetch from has to be added to `connect-src`.
- What needs JavaScript has the class `live` and is hidden without it.
- Whoever reads something doesn't want it to jump: what comes in later has its room from the beginning. `rest.mjs` checks that.
- `web/live/recordings.json` is what the buttons play while the homelab doesn't answer, and `web/live/lines.json` is what can be
  read then: real lines, and those behind the recorded experiments. Both are written by `dev/record.mjs`, not
  by hand.
- Only files that are there get the header that lets browsers keep them forever, one rule for each. The build writes those.

## In the checks

- Every check starts homelabs and browsers of its own, on ports from 20000 on, so they can run at the same time.
- Firefox only gives clicks to one window of each browser. A check that clicks needs `visitor()`, not `open()`.
- Keyhole limits visitors by address. A check that asks a lot pretends to be several with `CF-Connecting-IP`.
- To wait for something, use `tab.until()`, which waits in the page. Node 22 can only send Firefox 4096 messages in all.
- `still()` waits until the drawing doesn't move. Where questions travel, it moves again and again: start, pull and all.
