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
  if (all === null) return near === null ? "Nobody answered." : `Cloudflare answered${colo ? ` from ${colo}` : ""}, but nobody at my home did.`;
  const whole = `It's ${ms(all)} to my home and back`;
  if (near === null || near >= all) return `${whole}. That's the middle of ${times} tries.`;
  return `${whole}. ${ms(near)} of it goes to Cloudflare${colo ? `, whose building near you is called ${colo}, like the airport` : ""}, and ${ms(all - near)} from there to one of the laptops. That's the middle of ${times} tries.`;
}

export const ms = (n: number) => `${Math.max(1, Math.round(n))} ms`;
