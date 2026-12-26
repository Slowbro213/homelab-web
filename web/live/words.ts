// The sentences about the line to the homelab, and about what visitors do to it.
import { isOld, type News } from "./connection.ts";
import type { Logs } from "./logs.ts";
import type { Experiment, Run, StepName } from "./protocol.ts";
import type { Recording } from "./replay.ts";
import type { Count } from "./tape.ts";

/** What the buttons say. */
export const names: Record<Experiment, string> = {
  one: "Pull one out", all: "Pull out all three", new: "Swap all three", bad: "Put in a bad one", drift: "Add two behind Git's back",
};

/** What's about to happen. */
export const plans: Record<Experiment, string> = {
  one: "One of the three pods is deleted. It has five seconds to finish its work.",
  all: "All three pods are killed simultaneously, without warning. Nothing will respond to you until new ones are ready.",
  new: "The three pods are replaced by a new version, one after the other. My real projects are released the same way.",
  bad: "A new version that never gets ready. It's taken back after 12 seconds.",
  drift: "Five pods instead of three, changed in the cluster but not in Git. Argo CD will not be happy about this.",
};

const endings: Record<Experiment, (time: string) => string> = {
  one: (time) => `There were three again after ${time}.`,
  all: (time) => `There were three again after ${time}.`,
  new: (time) => `All three were swapped after ${time}.`,
  bad: (time) => `The bad one was gone again after ${time}.`,
  drift: (time) => `Argo CD had sent the two away after ${time}.`,
};

export function seconds(ms: number): string {
  const s = ms / 1000;
  return `${s < 10 ? s.toFixed(1) : Math.round(s)} seconds`;
}

export function many(n: number, one: string, more = `${one}s`): string {
  return `${n} ${n === 1 ? one : more}`;
}

/** For the middle of a sentence. Whoever has a name keeps it as it is. */
export function small(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function list(all: string[]): string {
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}

const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "Europe/Tirane" });

/** How long ago something was, as roughly as people say it. */
export function ago(now: number, then: number): string {
  const minutes = Math.round((now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${many(minutes, "minute")} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${many(hours, "hour")} ago`;
  const days = Math.round(hours / 24);
  return days < 14 ? `${many(days, "day")} ago` : `on ${date.format(then)}`;
}

const day = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "Europe/Tirane" });

/** Where and when a recording was made. */
export function recorded({ copy, run }: Recording): string {
  return `recorded ${copy ? "on a copy of my homelab " : ""}on ${day.format(run.at * 1000)}`;
}

/** How good the line is. It's only bad if something is known to be wrong. */
export function status(news: News, now: number): { good: boolean; bad?: boolean; text: string } {
  if (news.there === null) return { good: false, text: "Looking for my homelab" };
  if (!news.there) return { good: false, bad: true, text: "My homelab doesn't answer" };
  if (news.looked === null) return { good: false, text: "There's no reading of my homelab yet" };
  const ago = Math.max(0, Math.round((now - news.looked) / 1000));
  if (isOld(news, now)) return { good: false, text: `The last reading is ${many(Math.round(ago / 60), "minute")} old` };
  const down = news.panel?.machines.filter((m) => m.up === false).map((m) => m.name) ?? [];
  const more = down.length ? `, but ${list(down)} ${down.length > 1 ? "are" : "is"} down` : news.here && news.here > 1 ? `, and ${news.here} of you are here` : "";
  return { good: !down.length, bad: down.length > 0, text: `${news.panel?.pretend ? "Made up" : "Live"}, ${ago < 2 ? "just now" : `${ago} s ago`}${more}` };
}

/** How good the logs are, above a list with `count` lines. Lookout reads them at least twice a minute. */
export function reading({ recorded, kept, lost, looked, lines, pretend }: Pick<Logs, "recorded" | "kept" | "lost" | "looked" | "lines" | "pretend">, there: boolean | null, count: number, now: number): string {
  if (recorded) return kept ? `My homelab doesn't answer. Recorded on ${day.format(kept.log.at)}.` : "My homelab doesn't answer, and I can't get to the recording either.";
  if (there === false) return "My homelab doesn't answer anymore, so nothing new comes in.";
  if (lost) return "I can't get to the logs right now.";
  if (there === null || looked === undefined || !lines.length && looked !== null) return "Looking for the logs.";
  if (looked === null) return "Lookout hasn't read the logs yet.";
  const ago = Math.max(0, Math.round((now - looked) / 1000));
  if (ago > 150) return `Lookout hasn't got to the logs for ${many(Math.round(ago / 60), "minute")}, so there may be newer lines.`;
  return `The newest of ${many(count, `${pretend ? "made-up " : ""}line`)}, read ${ago < 2 ? "just now" : `${ago} s ago`}.`;
}

export type Button = { can: boolean; text: string };

/** Whether an experiment can be done right now, and what there's to say about it. `mine` is the visitor's own run. */
export function button(news: News, what: Experiment, mine: number | null, now: number): Button {
  const locked = (text: string): Button => ({ can: false, text });
  const { box } = news;
  if (news.there === null) return locked("Looking for the homelab.");
  if (news.recording) return locked(plans[news.recording.run.what]);
  if (!news.there) return { can: true, text: "My homelab doesn't answer. It may be turned off, or my internet may be down. These buttons play a recording of what happened another time." };
  if (!box && news.crowded) return locked("So many people are watching right now that there's no room for you to break something. I'll check again every minute.");
  if (!box) return locked("Looking at the three.");
  if (!box.glove) return locked("Glove isn't running right now, and it's the only one that may break anything.");
  if (box.run && !box.run.done) return locked(box.run.id === mine ? plans[box.run.what] : `Somebody else was faster: ${small(names[box.run.what])}. You can watch.`);
  const since = (now - news.boxAt) / 1000;
  const rest = Math.ceil(box.wait - since), own = Math.ceil((box.waits[what] ?? 0) - since);
  if (own > rest && own > 0) {
    const time = own > 90 ? `${Math.ceil(own / 60)} minutes` : many(own, "second");
    return locked(`It takes Argo CD longer to undo this if it's done too many times in a row. You can do it again in ${time}.`);
  }
  if (rest > 0) return locked(`They get ${many(rest, "second")} of rest.`);
  return { can: true, text: plans[what] };
}

/** What a run meant for the one who was watching, or for me in a recording. */
export function report(run: Run, count: Count, recording = false): { title: string; text: string } {
  if (run.steps.some((s) => s.what === "failed")) return { title: "This one really went wrong.", text: "I'll have to look at it myself." };
  const title = endings[run.what](seconds(run.ms));
  if (count.asked < 2) return { title, text: "" };
  const asked = `${recording ? "I" : "Your browser"} asked ${many(count.asked, "time")}`;
  if (count.missed === 0) return { title, text: `${asked} in the meantime, and got an answer every time.` };
  const dark = count.dark > 300 ? `, for ${seconds(count.dark)}` : "", why = count.dark > run.ms ? ". Traefik only hears of new ones every two seconds" : "";
  return { title, text: `${asked} and got no answer ${count.missed === 1 ? "once" : many(count.missed, "time")}${dark}${why}.` };
}

/** A line about some steps that belong together: which ones, and whom they're about. */
export type Told = { ms: number; what: StepName; lamps: string[]; who: string; text: string };

// Steps of the same kind within this many milliseconds are one line.
const together = 700;

/** The run as a list: who did what, and when. `presser` is who pressed the button. */
export function story(run: Run, presser: string): Told[] {
  const groups: { ms: number; what: StepName; lamps: string[]; on: string[] }[] = [], leaving = new Set<string>();
  for (const step of run.steps) {
    if (step.what === "deleted") leaving.add(step.lamp!);
    // Whoever gets killed is gone in the same moment.
    if (run.what === "all" && step.what === "gone" && leaving.has(step.lamp!)) continue;
    let group = groups.findLast((g) => g.what === step.what);
    if (!group || step.ms - group.ms > together || !step.lamp) groups.push(group = { ms: step.ms, what: step.what, lamps: [], on: [] });
    if (step.lamp) group.lamps.push(step.lamp);
    if (step.on && !group.on.includes(step.on)) group.on.push(step.on);
  }
  const seen = { deleted: 0 };
  return groups.map(({ ms, what, lamps, on }, i) => {
    // Some are sent away before they were even there.
    const late = what === "started" && lamps.every((l) => groups.slice(0, i).some((g) => g.what === "deleted" && g.lamps.includes(l)));
    const [who, text] = tell(run.what, what, list(lamps), lamps.length, on.sort(), presser, seen, late);
    return { ms, what, lamps, who, text };
  });
}

function tell(run: Experiment, what: StepName, lamps: string, n: number, machines: string[], presser: string, seen: { deleted: number }, late: boolean): [who: string, text: string] {
  const on = list(machines), both = machines.length > 1;
  const kubelet = !on ? "Kubelet" : both ? `Kubelets on ${on}` : `Kubelet on ${on}`;
  switch (what) {
    case "asked": return [presser, "pressed the button."];
    case "changed": switch (run) {
      case "bad": return ["Glove", "writes a version into the Deployment that can't work."];
      case "drift": return ["Glove", "tells the Deployment that it wants five. Git still says three."];
      default: return ["Glove", "writes a new version into the Deployment, and does nothing else."];
    }
    case "deleted": switch (run) {
      case "one": return ["Glove", `deletes ${lamps}. It gets five seconds to finish.`];
      case "all": return ["Glove", `kills ${lamps}.`];
      case "bad": return ["Deployment", `doesn't need ${lamps} anymore.`];
      case "drift": return ["ReplicaSet", `counts five, wants three, and sends ${lamps} away.`];
      default: return ["Deployment", seen.deleted++ ? `lets ${lamps} go, too.` : `sees that the new one works, and lets ${lamps} go.`];
    }
    case "made": switch (run) {
      case "one": return ["ReplicaSet", `counts two, wants three, and orders ${lamps}.`];
      case "all": return ["ReplicaSet", `counts too few, wants three, and orders ${lamps}.`];
      case "drift": return ["ReplicaSet", `counts three, wants five, and orders ${lamps}.`];
      default: return ["Deployment", `orders ${lamps} in the new version.`];
    }
    case "placed": return ["Scheduler", `picks ${on} for ${n > 1 ? "them" : lamps}.`];
    case "started":
      if (late) return [kubelet, `${both ? "have" : "has"} only just started ${lamps}, and ${both ? "stop" : "stops"} ${n > 1 ? "them" : "it"} again.`];
      return [kubelet, `${both ? "have" : "has"} started ${lamps}, and ${both ? "ask" : "asks"} whether ${n > 1 ? "they're" : "it's"} ready.`];
    case "ready": return [kubelet, `${both ? "hear" : "hears"} that ${lamps} ${n > 1 ? "are" : "is"} ready. From now on, ${n > 1 ? "they answer" : "it answers"} visitors.`];
    case "gone": return run === "all" ? ["Glove", `kills ${lamps}.`] : [kubelet, `${both ? "say" : "says"} that ${lamps} ${n > 1 ? "are" : "is"} gone.`];
    case "reverted": return run === "drift" ? ["Argo CD", "has compared the cluster with Git, and wants three again."] : ["Glove", "takes the broken version back."];
    case "helped": return ["Glove", "puts it back itself, because Argo CD hasn't noticed for a minute."];
    case "failed": return ["Glove", "has waited long enough and gives up."];
  }
}
