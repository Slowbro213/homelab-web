# What keyhole and the website say to each other

Two websites use it. [thanaspapa.com](https://thanaspapa.com) has this folder as `web/homelab/protocol/` and only needs
`/status` and `/run`. [homelab.thanaspapa.com](https://homelab.thanaspapa.com) has it as `protocol/` and shows the rest.
Tests on both sides read `examples.json` and `live.json`.

Only requests with an `Origin` that keyhole knows get an answer. It never answers with more than what is below, and a
request never has a body.

## `GET /status`

JSON, for the laptops on the lobby's desk. `null` means that nobody knows, which isn't 0.

| | |
|---|---|
| `v` | The version, 1. A website that knows another one shows nothing. |
| `pretend` | `true` if all of it is test data. Otherwise it's missing. |
| `uptime` | Seconds since the control node was started. |
| `age` | Seconds since somebody looked at the cluster. Everything below is from then. |
| `nodes` | Both machines, always in the same order, or none before the first reading: `name`, `role` (`control-plane` or `worker`), `up`, and `cpu` and `memory` in percent. |
| `pods`, `services` | How many there are. |

It's up to the website what is too old. Keyhole passes on the last reading, however old it is.

## `GET /run/<command>`

What the command prints, as text with at most 38 characters in a line, which fits on a phone. The commands are `uptime`, `date`,
`hostname`, `free`, `df`, `sensors`, `acpi`, `nodes`, `top`, `pods` and `services`.

## `GET /panel`

Everything that runs, as JSON. Times are in Unix seconds, and `null` means that nobody knows.

| | |
|---|---|
| `v` | The version, 2, as in all answers below. |
| `now`, `age` | What time it is here, and how many seconds ago somebody looked. |
| `machines` | Both of them, in the same order as in `/status`. `cpu`, `memory`, `disk` and `battery` are in percent, `temperature` in °C, `in` and `out` in bytes a second. `boot` is when it was started, and `diskHours` how long its disk has been on in all its life. |
| `parts` | The namespaces that visitors may know, by name. All of them are in `parts.txt`. `asleep` are the apps in it that are switched off until somebody needs them. About a part that is `sealed` there's nothing else to know. |
| `parts[].pods` | `on` is a machine or empty, `state` is `on`, `starting` or `stopping`. `cpu` is in thousandths of a core, `memory` in MiB. |
| `others` | How many more pods there are that visitors don't get to see. |
| `facts` | About Argo CD (`apps`, `synced`, and its last `changes`), the last good `backup`, Vault's own (`vault`), the database cluster (`postgres`), and the number of `volumes` and network `rules`. |

A change has a `commit` and a `repo` if anyone can look it up: `homelab` is on GitHub, and `dedup` and `keyhole` are on
git.thanaspapa.com.

## `GET /day`

How busy both machines were in the last 24 hours: one number every `step` seconds from `start` on, or `null`.

## `GET /live`

Server-sent events, each with JSON. All three come at the beginning, and then again whenever they change.

| | |
|---|---|
| `panel` | As above. |
| `box` | The glovebox, which is the part that visitors may break. |
| `company` | `here` is how many are watching. |

| `box` | |
|---|---|
| `glove` | Whether somebody is there to do what visitors wish. |
| `wanted`, `version` | How many lamps there should be, and in which version. |
| `lamps` | `state` is `waiting` for a machine, `starting`, `on` or `stopping`. |
| `run` | The experiment that's on, or else the last one. It began `at` that time, and `ms` is how long it has been going on, or how long it took. |
| `run.steps` | `asked`, `changed`, `deleted`, `made`, `placed`, `started`, `ready`, `gone`, `reverted`, `helped` (glove had to clean up) or `failed`, with the milliseconds since the beginning. |
| `wait`, `waits` | Seconds until the next one can start, and until a single one can if that takes longer. |

## `POST /box/<experiment>`

`one` switches one lamp off, `all` kills all of them, `new` releases a new version, `bad` one that doesn't work, and
`drift` wants more lamps than Git does. The answer is a `202` with the `id` that the run will have. `409` means that
somebody else's is on, or that the box needs a moment.

## `POST /gate/<switches>`

Shows a manifest to the guards of the cluster, as a rehearsal. `gate.json` in this folder has its lines, and the switches
that change them. The path has the ones that are on, in that order and with commas, or `none`.

`result` is `passed`, `stopped` or `unclear`. If it was stopped, `by` is `limits`, `pod-security` or `kyverno`, and
`reasons` are in that guard's own words.

## `GET /lamp`

That's not keyhole but one of the lamps, on the same address. It says its own ID as `lamp`, the machine it's `on`, and its
`version`. Any site may ask. If no lamp is on, Traefik answers with a `503`, which browsers don't let a page read.

## Otherwise

| | |
|---|---|
| `403` | Not from the website. |
| `404` | There's no such command, experiment or choice. |
| `409` | Not now, see above. |
| `429` | Too fast. An address may ask 8 times at once, and then once a second. Everything counts separately, `/status` and `/panel` every 2 seconds. Experiments are limited to 2 at once and one every 20 seconds, the guards to 6 and one every 3 seconds, and `/live` to 20 at the same time. |
| `503` | Too crowded, or the one who could answer isn't there. |

Each comes with a sentence as text, also for people. `Retry-After` says when to try again.
