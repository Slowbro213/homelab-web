// Which lamp is in which socket. A lamp stays where it is until it's gone.
import type { Lamp, Panel } from "./protocol.ts";

export class Sockets {
  readonly lamps: (Lamp | null)[];
  #was = new Map<string, number>();

  constructor(count: number) {
    this.lamps = new Array<Lamp | null>(count).fill(null);
  }

  /** Puts in what's there now. New lamps take the first free socket, and those without one aren't shown. */
  place(now: Lamp[]) {
    const left = new Map(now.map((lamp) => [lamp.id, lamp]));
    for (const [i, lamp] of this.lamps.entries()) {
      this.lamps[i] = (lamp && left.get(lamp.id)) ?? null;
      if (lamp) left.delete(lamp.id);
    }
    for (const lamp of left.values()) {
      const free = this.lamps.indexOf(null);
      if (free < 0) return;
      this.lamps[free] = lamp;
      this.#was.set(lamp.id, free);
    }
  }

  /** Where a lamp is, or was before it went out. */
  where(id: string): number | undefined {
    return this.#was.get(id);
  }
}

/** The lamps as they're on the big wall. Those who have no line to the box still get these. */
export function onTheWall(panel: Panel | null): Lamp[] | null {
  const box = panel?.parts.find((p) => p.name === "glovebox");
  return box?.pods.map((p) => ({ id: p.name.slice(-5), on: p.on, state: p.on === "" ? "waiting" : p.state, version: "" })) ?? null;
}
