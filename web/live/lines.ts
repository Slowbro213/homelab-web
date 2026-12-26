// What the lines from the logs say, in plain words. The sentences are in content/lines.yaml.
import { owner, size, span, workload, type Spot } from "./pods.ts";
import type { Experiment, LogLine, StepName } from "./protocol.ts";
import { ago, names, seconds, small, type Told } from "./words.ts";

/** A kind of line. `types` says what its values are, in keyhole's words. */
export type Kind = {
  kind: string; layer: string; part?: string; logo?: string;
  who: string; says: string[]; why: string; means: Record<string, string>; types: Record<string, string>;
};

/** What people call something in a namespace, or the namespace itself. Nothing if that's what Kubernetes calls it, too. */
export type Called = (space: string, name: string) => string | undefined;

export function titles(parts: { space: string; title: string }[], apps: { space: string; name: string; title: string }[]): Called {
  return (space, name) => {
    if (name) return apps.find((a) => a.space === space && a.name === name)?.title;
    // Some share a namespace, and then none of them stands for all of it.
    const here = parts.filter((p) => p.space === space);
    return here.length === 1 ? here[0]!.title : undefined;
  };
}

/** The values in a line by their names, in the order in which they come. */
export function values({ text }: LogLine): Map<string, string[]> {
  const all = new Map<string, string[]>();
  for (const piece of text) if (Array.isArray(piece)) {
    const [name, value] = piece, known = all.get(name) ?? [];
    if (!known.includes(value)) all.set(name, [...known, value]);
  }
  return all;
}

/** What a line says. The sentence goes on after `who`. */
export function tell(line: LogLine, { says, types }: Kind, called: Called): string {
  const all = values(line), first = (name: string) => all.get(name)?.[0], space = first("space") ?? line.part ?? "";
  const known = (name: string): string | undefined => {
    if (name === "on") return line.on;
    const text = first(name) ?? (name === "pod" ? line.pod : undefined);
    return text && plain(name, types[name] ?? "name", text, space, called);
  };
  const blank = /\{(\w+)\}/g, whole = (sentence: string) => [...sentence.matchAll(blank)].every(([, name]) => known(name!));
  return (says.find(whole) ?? says.at(-1)!).replace(blank, (_, name) => known(name) ?? "something");
}

/** A value, the way one would say it. */
function plain(name: string, type: string, text: string, space: string, called: Called): string {
  if (name === "wish") return small(names[text as Experiment] ?? text);
  switch (type) {
    case "span": return time(length(text));
    case "seconds": return time(Number(text) * 1000);
    case "size": return room(text);
    case "count": return Number(text).toLocaleString("en-US");
    case "space": return called(text, "") ?? text;
    case "name": return called(space, text) ?? short(text);
    // Keyhole's own images are in a folder.
    case "image": return text.slice(text.lastIndexOf("/") + 1);
    default: return text;
  }
}

/** The name of a pod without its number. The three in the glass box are called by nothing but the end of theirs. */
export function short(pod: string): string {
  return /^lamp-\w+-(\w{5})$/.exec(pod)?.[1] ?? workload(pod);
}

const units: Record<string, number> = { y: 31_557_600_000, month: 2_629_800_000, w: 604_800_000, d: 86_400_000, h: 3_600_000, min: 60_000, m: 60_000, s: 1000, ms: 1, us: 0.001, "µs": 0.001, ns: 0.000_001 };

/** A span of time in milliseconds. systemd writes 1h 2.972s, and programs in Go write 1h0m2.972s. */
export function length(text: string): number {
  return [...text.matchAll(/([\d.]+)(month|min|ms|us|µs|ns|[ywdhms])/g)].reduce((all, [, n, unit]) => all + Number(n) * units[unit!]!, 0);
}

function time(ms: number): string {
  return ms < 999.5 ? `${Math.ceil(ms)} ms` : ms < 100_000 ? seconds(ms) : span(ms / 1000);
}

const sizes: Record<string, number> = { B: 2 ** -20, K: 2 ** -10, M: 1, G: 2 ** 10, T: 2 ** 20 };

function room(text: string): string {
  const mib = parseFloat(text) * (sizes[text.at(-1)!] ?? 0);
  return mib < 9.95 ? `${Math.max(0.1, mib).toFixed(1)} MiB` : size(Math.round(mib));
}

/** The part that a line is about, which may be another one than who wrote it. */
export function about(line: LogLine, spots: Spot[]): string | undefined {
  const all = values(line), first = (...names: string[]) => names.map((name) => all.get(name)?.[0]).find(Boolean) ?? "";
  const space = first("space", "app", "repo", "image", "folder") || line.part || "";
  return owner(spots, space.slice(space.lastIndexOf("/") + 1), first("name", "pod") || line.pod || "")?.id;
}

const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const day = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const exact = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });

/** How often it came within an hour, when, and where. In a recording, nothing is a minute ago. This has to fit into one line on a phone, or the list would jump while time goes by. */
export function when({ at, on, times }: LogLine, now: number, recorded: boolean): string {
  const often = times ? `${times} times` : "";
  return [often, recorded ? `${date.format(at)}, ${clock.format(at)}` : `${often ? "last " : ""}${ago(now, at)}`, on ? `on ${on}` : ""].filter(Boolean).join(", ");
}

/** The same to the second, for whoever compares it with what's written in the line. */
export function moment({ at, on, times, since }: LogLine, now: number): string {
  const then = day.format(at), today = then === day.format(now) ? "Today" : then;
  return `${today} at ${exact.format(at)} your time${on ? `, on ${on}` : ""}.${times && since ? ` It's the last of ${times} like it since ${clock.format(since)}.` : ""}`;
}

// Nobody goes through more than that.
const most = 400;

/** The lines that this page has heard of, the newest first. */
export class Journal {
  lines: LogLine[] = [];
  #known = new Map<string, LogLine>();

  /** Takes lines in, and returns those that are new. One that comes often only has one place in an hour, and is new every time it comes. */
  add(lines: LogLine[]): LogLine[] {
    const news = lines.filter(({ id, at }) => (this.#known.get(id)?.at ?? -Infinity) < at);
    if (!news.length) return news;
    for (const line of news) this.#known.set(line.id, line);
    this.lines = [...this.#known.values()].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
    for (const old of this.lines.splice(most)) this.#known.delete(old.id);
    return news;
  }
}

/** The steps of an experiment that a line can be behind. */
const steps: Record<string, StepName[]> = {
  "glove.wish": ["asked"], "glove.released": ["changed", "reverted"], "glove.scaled": ["changed", "helped"], "glove.deleted": ["deleted"],
  "event.made": ["made"], "event.placed": ["placed"], "event.pulled": ["started"], "event.created": ["started"], "event.started": ["started"], "event.unready": ["started"],
  "event.stopped": ["deleted"], "event.deleted": ["deleted"], "pod.ready": ["ready"], "k3s.up": ["ready"], "k3s.refused": ["gone", "deleted"], "systemd.ended": ["gone"],
  "argocd.differs": ["reverted"], "argocd.sync": ["reverted"], "argocd.synced": ["reverted"],
};

/** Finds the lines behind each part of a story. Every line belongs to the part that's closest in time, out of those that it can be about. */
export function behind(told: Pick<Told, "ms" | "what" | "lamps">[], lines: LogLine[], start: number): LogLine[][] {
  const all: LogLine[][] = told.map(() => []);
  for (const line of lines) {
    const lamp = line.pod?.slice(-5), all_ = values(line);
    // Whoever changes how many there should be does it before they come, and before they go.
    const can = line.kind === "event.scaled" ? [all_.get("way")?.[0] === "down" ? "deleted" : "made"] : steps[line.kind] ?? [];
    let best = -1, least = Infinity;
    for (const [i, { ms, what, lamps }] of told.entries()) {
      const far = Math.abs(start + ms - line.at);
      if (can.includes(what) && (!lamp || !lamps.length || lamps.includes(lamp)) && far < least) [best, least] = [i, far];
    }
    all[best]?.push(line);
  }
  return all;
}
