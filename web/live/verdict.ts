// What the guards say, and how to say that.
import type { Verdict } from "./protocol.ts";
import { many } from "./words.ts";

export const guards = ["limits", "pod-security", "kyverno"] as const;
const names: Record<string, string> = { limits: "the limits", "pod-security": "Pod Security", kyverno: "Kyverno" };

export function summary(v: Verdict): string {
  if (v.result === "passed") return `It got past all three, in ${v.ms} ms. It would be running now if this weren't a rehearsal.`;
  if (v.result === "unclear" || !v.reasons.length) return "The answer wasn't clear, so I'd rather not say who stopped it.";
  return `Stopped by ${names[v.by]} after ${v.ms} ms, for ${many(v.reasons.length, "reason")}. In its own words:`;
}

/** The switches as keyhole wants to hear them. */
export function path(on: string[]): string {
  return on.join(",") || "none";
}
