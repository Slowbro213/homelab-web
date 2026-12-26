// What was measured about a request's way, and how to say it.

export const times = 5;

/** The one in the middle, so that a single slow answer doesn't count. */
export function middle(list: number[]): number {
  const sorted = [...list].sort((a, b) => a - b), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** Cloudflare names its buildings after the nearest airport. */
export function airport(trace: string): string {
  return /^colo=([A-Z]{3})$/m.exec(trace)?.[1] ?? "";
}

export type Trip = { colo: string; near: number | null; all: number | null; lamp: string; on: string };

export function story({ colo, near, all }: Trip): string {
  if (all === null) return near === null ? "There was no answer." : `Cloudflare answered${colo ? ` from ${colo}` : ""}, but my home didn't.`;
  const whole = `It's ${ms(all)} to my home and back`;
  if (near === null || near >= all) return `${whole}. That's the median of ${times} tries.`;
  return `${whole}. ${ms(near)} of it goes to Cloudflare${colo ? `, whose building near you is called ${colo}, like the airport` : ""}, and ${ms(all - near)} from there to one of the laptops. That's the median of ${times} tries.`;
}

/** How long something took, for a sentence. */
export const took = (n: number) => n < 1000 ? ms(n) : `${(n / 1000).toFixed(1)} s`;

/** How much slower it was in the drawing. Nobody needs to know that precisely. */
export function slower(shown: number, real: number): string {
  const times = shown / real, step = 10 ** Math.max(0, Math.floor(Math.log10(times)) - 1);
  return times < 5 ? "" : `The drawing took about ${(Math.round(times / step) * step).toLocaleString("en")} times as long.`;
}

export const ms = (n: number) => `${Math.max(1, Math.round(n))} ms`;
