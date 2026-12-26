# Control Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A website on which strangers see a real two-laptop Kubernetes cluster live, and may break a fenced-in piece of
it, with `keyhole` telling and doing a lot more than before.

**Architecture:** Three repos. `keyhole` (branch `glovebox`) gets a richer reading, a live stream and a third program,
`glove`, which holds the only token that can change something. `homelab-web` (this repo) is a static page with
TypeScript. `homelab` (branch `control-panel`, in a worktree) gets the rights and fences.

**Tech Stack:** Go 1.27 (standard library only in keyhole; esbuild and yaml in this repo's build), TypeScript 7 bundled
by esbuild and tested with `node --test`, Kubernetes 1.35, Kyverno, Argo CD.

**Spec:** [`2026-12-25-control-panel-design.md`](../specs/2026-12-25-control-panel-design.md)

## Global Constraints

- **Nothing is pushed, applied to the live cluster, or run with Terraform.** All of that waits for the owner.
- The checkout of `homelab` has the owner's own changes. Work there only in a separate worktree.
- Commits in `homelab` get no `Co-Authored-By` line. Commits in the other two do.
- Keyhole's `/status`, `/run` and `POST /reading` don't change, and its old tests stay as they are.
- `keyhole` and `homelab` are public. No private address, no name of a hidden project goes into code, tests or messages.
- Copy: plain words, short sentences, first person, American spelling, honest about limits.
- Pages work without JavaScript. Strict CSP: nothing inline, nothing from other hosts except keyhole.
- Lamps never flash faster than twice a second, and not at all with `prefers-reduced-motion`.

---

## Interfaces

Everything below is fixed before the work starts, because both sides rely on it.

### Between keyhole and browsers

| | Answer |
|---|---|
| `GET /panel` | `Panel` |
| `GET /day` | `Day` |
| `GET /live` | server-sent events `panel` (`Panel`), `box` (`Box`), `company` (`{"here":3}`), and a comment every 20 s |
| `POST /box/<one\|all\|new\|bad\|drift>` | `202 {"id":17}`; `409` someone else's turn, `429` too fast, `503` glove isn't there; with `Retry-After` |
| `POST /gate/<switches>` | `Verdict`. Switches are `none`, or some of `memory,root,privileged,disk,network,latest`, in this order |

```ts
type Panel = { v: 2; pretend?: true; now: number; age: number | null; machines: Machine[]; parts: Part[]; others: number; facts: Facts };
type Machine = { name: string; role: "control-plane" | "worker"; up: boolean | null; cpu: number | null; memory: number | null;
  temperature: number | null; disk: number | null; battery: number | null; plugged: boolean | null; boot: number | null;
  diskHours: number | null; in: number | null; out: number | null };
type Part = { name: string; pods: Pod[]; asleep: string[]; sealed?: true };         // a namespace; others = pods of hidden ones
type Pod = { name: string; on: string; state: "on" | "starting" | "stopping"; restarts: number; since: number | null; cpu: number | null; memory: number | null };
type Facts = { apps: number | null; synced: number | null; changes: Change[]; backup: number | null; vault: number | null;
  postgres: { copies: number; primary: string; behind: number | null } | null; volumes: number | null; rules: number | null };
type Change = { app: string; at: number; commit?: string; repo?: string };           // both only if anyone can look it up
type Day = { v: 2; start: number; step: number; machines: { name: string; cpu: (number | null)[]; memory: (number | null)[]; temperature: (number | null)[] }[] };
type Box = { v: 2; glove: boolean; wanted: number; version: string; lamps: Lamp[]; run: Run | null; wait: number; waits: Record<string, number> };
type Lamp = { id: string; on: string; state: "waiting" | "starting" | "on" | "stopping"; version: string };
type Run = { id: number; what: string; at: number; ms: number; done: boolean; steps: Step[] };   // the running one, or else the last one
type Step = { ms: number; what: StepName; lamp?: string; on?: string };
type StepName = "asked" | "changed" | "deleted" | "made" | "placed" | "started" | "ready" | "gone" | "reverted" | "helped" | "failed";
type Verdict = { v: 2; ms: number; result: "passed" | "stopped" | "unclear"; by: "limits" | "pod-security" | "kyverno" | ""; reasons: { rule: string; text: string }[] };
```

Times are Unix seconds. CPU of a pod is in thousandths of a core, memory in MiB. A machine's are in percent. `null` is
"nobody knows", and an empty name of a machine is "none yet".

### A lamp

`GET /lamp` answers `{"lamp":"x7k2p","on":"tux","version":"12"}`, on the page's own address. `GET /ready` is for Kubernetes.

### Inside

| | |
|---|---|
| lookout → keyhole `:8081` | `POST /panel` → `200 {"watching":3}`; `POST /day` → `204`; `POST /reading` as before |
| glove → keyhole `:8082` | `POST /box` → `204`; `GET /wish` → `200 {"id":17,"do":"one"}` or `{"id":18,"gate":["root"]}`, or `204` after 20 s; `POST /verdict` `{"id":18,"verdict":{…}}` → `204` |

---

## Part A: keyhole

`git worktree add .worktrees/glovebox -b glovebox` in `~/Gitea/keyhole`.

| File | What it's for |
|---|---|
| `internal/panel/panel.go` | The types above, `Parse` and `Check`: what keyhole accepts |
| `internal/panel/names.go` | The list of parts that may be named, and the words to hide |
| `internal/box/box.go` | `Box`, `Wish`, `Verdict`, the experiments, `Parse` and `Check` |
| `internal/gate/gate.go` + `gate.json` | The manifest, its switches, and the YAML for a choice of them |
| `internal/kube/kube.go` | A small client for the Kubernetes API: get, list, watch, create, patch, delete |
| `internal/cluster/` | As before, on top of `kube` |
| `internal/survey/` | Reads metrics and makes a `Panel` and a `Day` out of them |
| `internal/glove/` | Watches the box, does wishes, reads what guards say |
| `internal/lamp/` | The program that a lamp is |
| `internal/web/{panel,live,box}.go` | The new answers |
| `internal/madeup/` | A made-up homelab that acts like the real one |

- [x] **A1: What may be told.** `panel` with its types, `Parse(text, machines) (Panel, error)`, `Names.Public(ns)`, `Hidden(namespaces) Words`, `Words.In(name) bool`.
  Tests: a good panel passes; an unknown part, an unknown machine, a name with a capital, a slash or 64 letters, a negative number, 500 pods, or an unknown field is refused. Hidden words: from `[website, cloudflare, acme-shop, cloudflare-pal]` come `acme`, `shop`, `pal` and not `cloudflare`.
- [x] **A2: The box and the gate.** `box.Parse`, `box.Experiments`, `gate.Parse("root,latest") (Choice, error)`, `Choice.YAML() string`.
  Tests: 64 choices give 64 different manifests that all parse; wrong order, doubles and unknown names are refused.
- [x] **A3: Keyhole answers.** Panel, day, stream, wishes, verdicts, limits.
  Tests: old tests unchanged; a second run gets 409 while one is on; the stream sends the state at once and on every change; more than 20 streams of one address get 429; a wish that glove never fetches ends in 503; nothing but known names gets through.
- [x] **A4: Lookout sees more.** `survey.Metrics(r, wanted, func(name, labels, value))`, `survey.Look`, `survey.Day`.
  Tests on recorded answers: pods land on the right machine and in the right part; hidden ones are only counted; finished jobs are left out; missing sources leave `null`.
- [x] **A5: Glove.** `kube.Client`, `glove.Run(ctx)`.
  Tests against a small fake API: each experiment's requests and steps, a restart in the middle of a run, refusals of all guards, addresses in an error text.
- [x] **A6: The lamp.** Tests: it isn't ready in its first moment, goes on answering for 3 s after SIGTERM, never gets ready when broken.
- [x] **A7: Pretend.** The same page against a made-up homelab: `go run ./cmd/pretend`.
- [x] **A8: Manifests and words.** `deploy/k8s` (glove), `deploy/glovebox` (lamps), `protocol/`, README, Dockerfile.

Check: `go vet ./... && go test -race ./...`

## Part B: the site

| File | What it's for |
|---|---|
| `cmd/site` | `build` and `serve` (with `-keyhole` and `-lamps` for development) |
| `cmd/host`, `internal/hosting` | What runs online, taken over from the CV site |
| `internal/pages` | Templates and content → files, assets with a hash in their name, checks |
| `content/parts.yaml` | What each part is, why it's there, where to read on |
| `content/routes.json` | Who may talk to whom, made by `cmd/routes` from the cluster's network rules |
| `content/log.yaml` | The incidents with their steps |
| `web/look/*.css` | The look, one file for each instrument |
| `web/panel/*.ts` | One file for each instrument, with everything that needs no browser in files of its own |
| `web/checks/*.mjs` | Firefox |

- [x] **B1: Skeleton and look.** Fonts, colors in both lights, tiles, plates, lamps. Judge by screenshots before going on.
- [x] **B2: Content.** Parts, routes, log. Test: every public part of keyhole's list has a text and the other way round; every link into the notes exists.
- [x] **B3: The line to keyhole.** `connection.ts`: stream, falling back to asking every 15 s, and what counts as old. Tests with a fake clock.
- [x] **B4: The red button.** Lamps, selector, cover, recorder, list of steps.
- [x] **B5: Everything that's on.** Map, both orders, plate, lit routes. Tests for the router: it never crosses a part, and finds a way whenever there is one.
- [x] **B6: Two laptops.** Meters, day, clock.
- [x] **B7: How you got here.**
- [x] **B8: The guards.**
- [x] **B9: Asleep.**
- [x] **B10: Log book with annunciator.**
- [x] **B11: How a change gets in, and why strangers may press the button.**
- [x] **B12: Checks.** Three widths, both lights, no JavaScript, no homelab, keyboard only, reduced motion, contrast, size.

## Part C: homelab

`git worktree add ../homelab-control-panel -b control-panel` in `~/Github/homelab`.

- [x] **C1:** Namespaces `glovebox`, `glovebox-gate`, `homelab-web`; quotas, limits, network rules; glove's account and rights; the policy on the lamps' Deployment; lookout's right to read applications and its way to the metrics; projects and Applications; `homelab` in `tunnel_hostnames`.

## Part D: a real copy

- [x] **D1:** `dev/copy.sh up` in this repo: two k3s containers named like the laptops, Kyverno with the homelab's values and rules, kube-state-metrics, Prometheus, Argo CD, and the manifests of parts A and C.
- [x] **D2:** All five experiments and the 64 manifests against it, with the page in Firefox.
- [x] **D3:** What glove must not be able to do: read secrets, delete elsewhere, really create in the gate, change the lamp's image, want 100 lamps.
- [x] **D4:** Record a run for visitors who come while the homelab is off.

## Part E: hand over

- [x] **E1:** `docs/going-online.md`, README, CLAUDE.md, screenshots, and a short report.
