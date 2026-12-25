// The arithmetic behind the curves.

/** A line through everything that was measured. Where nothing was, it has a gap. */
export function curve(values: (number | null)[], x: (i: number) => number, y: (value: number) => number): string {
  let d = "", down = false;
  for (const [i, value] of values.entries()) {
    if (value !== null) d += `${down ? "L" : "M"}${round(x(i))} ${round(y(value))}`;
    // A lone number is a dot, which needs a line of no length.
    if (value !== null && !down && (values[i + 1] ?? null) === null) d += "h0";
    down = value !== null;
  }
  return d;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Which of the evenly spaced steps is nearest to a place on the paper. */
export function nearest(at: number, left: number, right: number, steps: number): number {
  return Math.max(0, Math.min(steps - 1, Math.round((at - left) / (right - left) * (steps - 1))));
}

/** The steps that are on a full hour, and which hour that is. */
export function hours(start: number, step: number, steps: number, zone: string): { at: number; hour: number }[] {
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "numeric", hourCycle: "h23" });
  const list: { at: number; hour: number }[] = [];
  for (let i = 0; i < steps; i++) {
    const [hour, minute] = clock.format((start + i * step) * 1000).split(":").map(Number);
    if (minute === 0) list.push({ at: i, hour: hour! });
  }
  return list;
}

/** A number of bytes in a second, as people say it. */
export function flow(bytes: number): string {
  if (bytes < 950) return `${Math.round(bytes)} bytes`;
  return bytes < 950_000 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}
