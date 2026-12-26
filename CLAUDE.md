# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`homelab.thanaspapa.com`: one static page that shows the owner's homelab live, as the control room of a power station. A
lamp is a pod, a lit line is a network rule, and the red button really breaks something. The page is only half of it. The
other half is [`keyhole`](https://git.thanaspapa.com/thanas-papa/keyhole), whose three programs tell the page how the
homelab is (`lookout`), do what visitors wish (`glove`), and stand between both and the visitors (`keyhole`). The rights and
fences around them are in the homelab repo.

The design is in `docs/superpowers/specs/`, with what was left out on purpose. How it gets online is in the README and in
`docs/going-online.md`. **A push to `main` on Gitea puts it online**, so ask before pushing.

## Commands

```bash
npm ci --ignore-scripts          # once: only TypeScript and Node's types
./build.sh                       # types, all tests without a browser, and dist/
node --test --test-name-pattern "no stream" web/panel/connection.test.ts
go test ./internal/pages -run TestTicks

(cd ../keyhole && go run ./cmd/pretend)          # a made-up homelab, or: pretend degraded|stale|unknown
go run ./cmd/site serve -keyhole http://localhost:8082 -lamps http://localhost:8083

node web/checks/run.mjs          # nine checks in Firefox, or only: run.mjs press map
CHROMIUM=/path node web/checks/run.mjs
```

- After a change to the page, run the browser checks. They aren't part of `build.sh`.
- After a change that has to do with the cluster, use `dev/copy.sh` (Docker, about 4 GB of memory). It installs what's
  **committed** in this repo, in `$KEYHOLE` and in `$HOMELAB`. Then `dev/fence.sh` tries everything that glove must not be
  able to do, `dev/guards.mjs` shows the guards all 64 manifests, and `dev/visit.mjs` presses the button in a browser.
- Never develop or run checks against the real keyhole. `dev/record.mjs` is made for it, but it presses the real button.

## Rules

- **Three of the owner's projects are never named,** in the site, the code, a test or a commit message. They count in the
  totals and appear as "another project". Lookout does that for its answers. If a part is missing on the map, don't add it
  without asking.
- **Nothing that isn't checked goes on the page.** Every number and claim in `content/` and `web/pages/` comes from the
  homelab's repo, its notes or a measurement. If you can't find where one comes from, ask.
- **A reading is never shown as current when it isn't.** `null` means that nobody knows, and isn't 0. After five minutes the
  lamps go dark (`tooOld` in `connection.ts`). A recording is always called one.
- Red means trouble, and nothing else is red except for the button.
- Copy and comments: plain words, short sentences, American spelling, in the owner's voice, honest about limits.

## How it's put together

- `internal/pages` turns `content/` and `web/` into files in memory, `cmd/site` writes or serves them, and `cmd/host` is all
  that runs online. A mistake in `content/` stops the build. So does a part without a text, or a text without a part, by
  the list in `protocol/parts.txt`.
- `protocol/` is a copy from keyhole's repo. After a change there, copy it again. Both sides have to agree on `v`.
- `content/routes.json` is made by `cmd/routes` from the cluster's network rules. Don't edit it.
- **One instrument, one name:** `web/pages/x.html`, `web/look/x.css` and `web/panel/x.ts` belong together. `main.ts` hands
  every piece of news from `connection.ts` to each of them.
- What works without a browser is in files that don't import `dom.ts`, because that one needs a window. Those have tests.
- Node drops the types itself, so only syntax that it can drop is allowed (`erasableSyntaxOnly`), and imports end in `.ts`.
- The security policy in `web/_headers` forbids inline scripts and `style` attributes. Setting a style from a script is fine.
  A new address to fetch from has to be added to `connect-src`.
- Everything lies on tiles of 24 pixels (`--t`), because the map's router draws its lines on them. Don't break that grid in
  `map.css`.
- What needs JavaScript has the class `live` and is hidden without it.
- `web/panel/recordings.json` is what the button plays while the homelab doesn't answer. It's written by `dev/record.mjs` and
  not by hand. It's part of the script, because the page can come from Cloudflare's cache when nothing else can be loaded.

## In the checks

- Every check starts homelabs and browsers of its own, on ports from 20000 on, so they can run at the same time.
- Firefox only gives clicks to one window of each browser. A check that clicks needs `visitor()`, not `open()`.
- Keyhole limits visitors by address. A check that asks a lot pretends to be several with `CF-Connecting-IP`.
