# The control panel: design

> Replaced by [Taken apart](2026-12-26-taken-apart-design.md) on 26 December 2026. What this one says about keyhole, lookout and
> glove still counts. What it says about the page doesn't.

Date: 2026-12-25. Status: **written and built overnight while the owner slept, not approved yet.** Section 2 lists what
was decided without them. Nothing in here is online, and nothing has been pushed.

## 1. What it's for

A website that shows off the homelab, in the role that [dedup.thanaspapa.com](https://dedup.thanaspapa.com) has for
Dedup: a showcase of its own that [thanaspapa.com](https://thanaspapa.com) links to. Assumed address:
`homelab.thanaspapa.com`.

Someone who opens it should know within ten seconds that this is a real Kubernetes cluster on two old laptops, that what
they see is live, and that they may break a piece of it. Someone who stays should understand how it's put together and
why. The published notes on thanaspapa.com stay the place for details. The site links to them and doesn't repeat them.

`keyhole` grows with it, because so far it tells visitors seven numbers. Three things have to stay true:

- Nothing secret or sensitive gets out.
- No visitor can touch anything but the piece that's meant for it.
- The lobby and the terminal on thanaspapa.com keep working without a change.

## 2. Decisions

**By the owner:**

| | |
|---|---|
| Visitors may act on the live cluster, fenced in | Pods in a namespace of their own, bad manifests as a dry run, waking apps that are public anyway. Fixed choices and strict limits, and a separate program holds the token. |
| Three projects stay unnamed | They count in the totals and appear as "another project". |
| Anything else in the homelab may be seen | As long as it leaks no secrets or sensitive information. |

**Without the owner, open to a veto:**

| | Why |
|---|---|
| The look: the control room of a power station | Section 3. |
| Five experiments instead of one | Each shows something different that Kubernetes or Argo CD does, and all of them use the same button. |
| Lookout reads kube-state-metrics and Prometheus | They know which pod runs where without any new right in the cluster. Reading pods from the API would also hand lookout their environment variables. |
| Lookout may read Argo CD's applications | The only new right to look. It gives "58 of 59 match Git" and the commit that's running. Everything in them comes from Git, and most of that is public. Easy to leave out: the site then hides that part. |
| Falco's state isn't shown | A visitor shouldn't learn when the guard is away. |
| Dark and light follow the visitor's system | A switch called "Room light" changes it. |

## 3. The idea

A power station's control room, with everything that belongs into one, for two old laptops. It's a little absurd on
purpose, and it fits better than any dashboard would:

- **Handles that flash.** A control room's switches show what you asked for, and flash for as long as the plant isn't
  there yet. That is all that Kubernetes does, all day: compare what's wanted with what is, and work until they match.
- **Mimic panels.** The plant is drawn on the wall in small square tiles, with a lamp for everything that runs and lines
  that light up. Here a lamp is a pod, and the lines are the network rules.
- **Guarded buttons.** What does damage sits under a cover that you lift first. Ours really does something.
- **Recorders.** Pens on moving paper write down what happened. Ours writes down the visitor's own requests.
- **Annunciators.** A wall of small windows with a text in each, lit from behind when something is wrong. Ours replay
  real incidents.
- **A log book.** Every shift writes down what went wrong.

Every part of the look has to do one of these jobs. There are no screws, dials or cables for decoration.

**Colors.** The pale green of such rooms, ivory plates, black Bakelite, and lamps as the brightest things on the page. A
warm light means "runs", dark means "doesn't", and red means trouble. Red is used for nothing else, except for the one
button. No state is told by color alone.

**Fonts.** Routed Gothic for everything that would be engraved. It's a free copy of the lettering that was cut into real
panels. B612 for reading, which Airbus had made for cockpit screens, and its Mono for readings.

**Grid.** Everything sits on tiles of 24 pixels, so lines and lamps meet exactly, on every width.

**Room light.** Lights on is the pale green room. Lights off is the night shift, where the lamps do most of the work.

## 4. The page

One page, from top to bottom:

1. **The red button.** Three real lamps, a selector with five experiments, the button under its cover, and the recorder.
   The recorder starts by itself: once a second the visitor's browser asks for a lamp, and the paper shows which one
   answered.
2. **What just happened.** The same run as a list with real times: who noticed, who decided, who did it. Before anyone
   has pressed anything, it shows the last run.
3. **Everything that's on.** All pods as lamps, sorted by what they're for or by laptop. Choose a part and the page says
   what it is and why it's there, lists its pods, and lights up the lines to everything it may talk to.
4. **Two laptops.** Meters for processor, memory and temperature, the last 24 hours, and the hours each disk has been on.
5. **How you got here.** The visitor's own request from Cloudflare to the lamp that answered, with measured times.
6. **Get something past the guards.** Six switches change a real manifest. It goes to the real API server as a dry run,
   and the page shows which guard stops it and what it says.
7. **Asleep.** What's switched off until someone asks for it, and a button that wakes one up.
8. **The log book.** Real incidents from the homelab's notes, replayed on the annunciator, and what changed afterwards.
9. **How a change gets in.** From a push to a running pod, and the last changes that Argo CD made.
10. **Why strangers may press the button.** The three programs, what each can't do, and the limits.

**Without JavaScript** the texts, the map with its parts, the log book and the explanations are there, and the live
parts say what they need. **Without the homelab** the page says so, turns the lamps off, and the button plays a
recording of the chosen experiment that is labeled as one. The recordings are part of the page's script, because
Cloudflare keeps the page for a week when nothing else can be loaded. A reading is never shown as current when it isn't.

## 5. The five experiments

They happen in the namespace `glovebox`: a sealed box with gloves in its side, for handling what you'd rather not touch.
Three pods run in it. Each is a program that answers with its own name, and nothing else.

| | What really happens | What it shows |
|---|---|---|
| **One lamp** | A pod is deleted and gets five seconds to finish. | Nobody notices. A new one is there before the old one is gone. |
| **All lamps** | All three are killed at once, without a warning. | A real outage of a few seconds, which ends by itself. |
| **New version** | The Deployment gets a new version, and Kubernetes replaces one pod after another. | A release without a single lost request. |
| **Broken version** | The same with one that never gets ready. After 12 seconds it's taken back. | A bad release that visitors never see. |
| **Behind Git's back** | Two more lamps than Git says. | Argo CD notices and takes them away again. |

One experiment runs at a time, and everyone who is on the page sees it. Whoever comes second sees that the button is
locked and for how long.

## 6. Parts

```
browser ── Cloudflare ── Traefik ─┬─ homelab-web              the page
                                  ├─ lamp ×3                  in the glovebox
                                  └─ keyhole ◄─ readings ─── lookout ──► API, kube-state-metrics, Prometheus
                                        ▲
                                        └─ wishes, results ── glove ───► API: the glovebox, and nothing else
```

Keyhole stays what it is: it faces the visitors, has no token and can't connect to anything. Lookout stays what it is: it
can look, and nobody can connect to it. New is **glove**, built like lookout. It fetches wishes from keyhole, does them,
and tells what happened. Nobody can connect to it either.

What visitors can send is still only a name from a closed list. If someone took over keyhole, all they'd have is that
same list.

### 6.1 Glove's rights

| Where | What | Why it's enough |
|---|---|---|
| `glovebox` | see and delete pods | |
| `glovebox` | change the Deployment `lamp` | A policy in the API server lets it change a single note on the pods, the version, and how many lamps are wanted, from 3 to 5. A quota stops at 8 pods in any case. |
| `glovebox-gate` | create pods | They're always dry runs. Should one ever not be, a quota of 0 pods stops it. |

The rights, the policy, the quotas and the network rules are in the homelab repo, so nothing in keyhole's repo can widen
them. That's how lookout's rights work already.

The policy is a `ValidatingAdmissionPolicy` and not one for Kyverno, as first planned. Kyverno would have had to look at
every change to any Deployment, and whenever it doesn't answer, nothing in the whole cluster could have been released.

### 6.2 What can't get out

- **Names go by a list.** Lookout only passes on the names of namespaces that are written down in its code. Everything
  else becomes "another project", also a namespace that's added next year.
- **Hidden names are hidden everywhere.** Backup jobs and Argo CD's applications carry the names of other namespaces.
  Lookout works out the hidden words by itself, from the namespaces that aren't on the list, and drops every name that
  contains one.
- **Never sent:** addresses, environment variables, logs, events, alerts, versions of programs, error texts of the
  cluster, and anything about other visitors except how many there are.
- **Checked twice.** Keyhole refuses a reading that contains anything unexpected, as before.
- **What a guard says is shown as it is,** but only if it's one of the known guards and the text has nothing in it that
  looks like an address. Otherwise the page only says that it was refused.

### 6.3 Limits

| | An address | Everyone together |
|---|---|---|
| The live stream | 20 at once | 200 at once |
| Experiments | 2 at once, then 1 every 20 seconds | 1 at a time, then 3 seconds of rest; 30 at once, then 120 an hour |
| Adding lamps behind Git's back | | once in 6 minutes, because Argo CD gets slower when it's done often |
| Asking the guards | 6 at once, then 1 every 3 seconds | 10 at once, then 2 a second |
| A lamp | 40 at once, then 10 a second | 400 at once, then 200 a second |

Nothing about visitors is logged or stored.

The limits are also there for what a button press leaves behind. Each new lamp would have added about 150 series to
Prometheus, and one stranger could have filled its memory within hours. Prometheus ignores the lamps now.

### 6.4 What keyhole answers

In [keyhole's `protocol/`](https://git.thanaspapa.com/thanas-papa/keyhole), which this repo mirrors like the CV site does.
`/status` and `/run` stay as they are. New are `/panel`, `/day`, `/live` (server-sent events), `/box/<experiment>` and
`/gate/<switches>`.

## 7. When something is missing

| | What visitors see |
|---|---|
| Keyhole doesn't answer | "My homelab isn't answering", all lamps dark, the recorded run |
| Keyhole answers, lookout doesn't | The last picture, and how old it is. Older than 5 minutes: lamps dark |
| `tux` is off | Its lamps go dark and turn up on `cachyos`. Temperatures and history are missing, because Prometheus was on `tux` |
| Glove isn't there | The button is locked and says why. The rest works |
| Argo CD doesn't take the lamps back within 60 seconds | Glove does, and the page says that it wasn't Argo CD this time |
| Glove restarts in the middle of a run | It puts the box back into its normal state before it takes the next wish |

## 8. How it's built

Like the CV site: a Go program builds static files, a small one serves them, TypeScript is bundled with esbuild, and
nothing is loaded from other hosts. No frameworks. Keyhole keeps using only Go's standard library.

## 9. How it's checked

- Go and TypeScript tests for everything that works without a browser.
- `go run ./cmd/pretend` in keyhole's repo makes up a homelab that behaves like the real one, experiments included.
- **A real copy.** Two containers with k3s, named like the laptops, with the homelab's own Kyverno rules, network rules,
  Argo CD and Prometheus. The five experiments, the guards and glove's rights are tried there, including what glove
  must *not* be able to do.
- Firefox opens the page at three widths, in both lights, and presses every button.

## 10. Left out on purpose

- **Free text that reaches the cluster.** There's no shell, and there won't be one.
- **Sound,** accounts, a guest book, a list of who pressed what.
- **Alerts and their state.** They'd tell strangers when nobody is looking.
- **A 3D model of the laptops.** It would be the biggest file on the site, and tell nothing.

## 11. What only the owner can do

Going online needs pushes to `keyhole` and `homelab`, which change the live cluster, and `terraform apply` for the
address. The steps are in [`docs/going-online.md`](../../going-online.md).
