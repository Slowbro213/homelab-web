// Colors. Mixing them here is much cheaper than letting the canvas read them again in every frame.

export const ink = "#0c0d10", paper = "#ffffff", trouble = "#e5261f";

const mixed = new Map<string, string>();
const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** So much of a color, and the rest of another one. `see` is how well it covers what's behind. */
export function mix(color: string, other: string, share: number, see = 1): string {
  share = Math.round(share * 50) / 50;
  const key = `${color}${other}${share}/${see}`, known = mixed.get(key);
  if (known) return known;
  const a = parts(color), b = parts(other), text = `rgba(${a.map((v, i) => Math.round(v * share + b[i]! * (1 - share))).join()},${see})`;
  mixed.set(key, text);
  return text;
}

/** The same, but as a color that can be mixed again. */
export function tint(color: string, by: number): string {
  const key = `${color}+${by}`, known = mixed.get(key);
  if (known) return known;
  const text = `#${parts(color).map((v) => Math.round(v + (255 - v) * by).toString(16).padStart(2, "0")).join("")}`;
  mixed.set(key, text);
  return text;
}

export const lighter = (color: string, by: number, see = 1) => mix(color, paper, 1 - by, see);
export const darker = (color: string, by: number, see = 1) => mix(color, "#000000", 1 - by, see);
/** The color of a wall on which so much light falls. */
export const wall = (color: string, light: number, see = 1) => mix(color, "#000000", 0.56 + 0.38 * light, see);
