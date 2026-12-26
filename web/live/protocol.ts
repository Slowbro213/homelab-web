// What keyhole answers. protocol/README.md says what it means.

export type Shape = "on" | "starting" | "stopping";
export type Pod = { name: string; on: string; state: Shape; restarts: number; since: number | null; cpu: number | null; memory: number | null };
export type Part = { name: string; pods: Pod[]; asleep: string[]; sealed?: true };
export type Machine = {
  name: string; role: "control-plane" | "worker"; up: boolean | null; cpu: number | null; memory: number | null; temperature: number | null;
  disk: number | null; battery: number | null; plugged: boolean | null; boot: number | null; diskHours: number | null; in: number | null; out: number | null;
};
export type Change = { app: string; at: number; commit?: string; repo?: string };
export type Facts = {
  apps: number | null; synced: number | null; changes: Change[]; backup: number | null; vault: number | null;
  postgres: { copies: number; primary: string; behind: number | null } | null; volumes: number | null; rules: number | null;
};
export type Panel = { v: 2; pretend?: true; now: number; age: number | null; machines: Machine[]; parts: Part[]; others: number; facts: Facts };
export type Series = { name: string; cpu: (number | null)[]; memory: (number | null)[]; temperature: (number | null)[] };
export type Day = { v: 2; pretend?: true; start: number; step: number; machines: Series[] };

export const experiments = ["one", "all", "new", "bad", "drift"] as const;
export type Experiment = (typeof experiments)[number];
export type Lamp = { id: string; on: string; state: "waiting" | Shape; version: string };
export type StepName = "asked" | "changed" | "deleted" | "made" | "placed" | "started" | "ready" | "gone" | "reverted" | "helped" | "failed";
export type Step = { ms: number; what: StepName; lamp?: string; on?: string };
export type Run = { id: number; what: Experiment; at: number; ms: number; done: boolean; steps: Step[] };
export type Box = { v: 2; glove: boolean; wanted: number; version: string; lamps: Lamp[]; run: Run | null; wait: number; waits: Record<string, number> };
export type Reason = { rule: string; text: string };
export type Verdict = { v: 2; ms: number; result: "passed" | "stopped" | "unclear"; by: "limits" | "pod-security" | "kyverno" | ""; reasons: Reason[] };

/** Reads an answer. One in a version that this page doesn't know is as good as none. */
export function read<T extends { v: 2 }>(text: string): T | null {
  try {
    const answer = JSON.parse(text);
    return answer?.v === 2 ? answer : null;
  } catch {
    return null;
  }
}
