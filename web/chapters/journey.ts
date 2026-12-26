// A request that one can follow: a dot that goes from stop to stop, and says at each of them what happens there.
import { between, limit, smooth } from "../model/space.ts";
import type { Trip } from "../model/model.ts";
import { calm } from "./dom.ts";
import type { Stage } from "./stage.ts";

/** A place where it stops, and what it passes on the way there. Who's where can change, so that's looked up again and again. */
export type Stop = { at: () => string; past: (() => string) | null; name: string; does: string };

export class Journey {
  /** Whether it goes on. Whoever scrolls away ends it. */
  on = true;
  #stage: Stage;
  #stops: Stop[];
  #trip: Trip;
  /** Where each stop is among all the places on the way. */
  #marks: number[] = [];
  #free: (() => void) | null = null;

  /** It starts at the first stop, or wherever the last one was. */
  constructor(stage: Stage, stops: Stop[], last: Trip | null = null) {
    this.#stage = stage;
    this.#stops = stops;
    this.#trip = stage.model.trip = { way: [], here: last?.here ?? 0, far: last?.far ?? 0, say: null, lost: false };
    let places = 0;
    for (const { past } of stops) this.#marks.push((places += past ? 2 : 1) - 1);
    this.look();
  }

  /** Looks up again who's where. */
  look() {
    this.#trip.way = this.#stops.flatMap((s) => s.past ? [s.past(), s.at()] : [s.at()]);
    this.#stage.wake();
  }

  /** Goes to a stop, and says there what happens. False means that it has ended before that. */
  async to(n: number, does = this.#stops[n]!.does, lasts = 640): Promise<boolean> {
    const trip = this.#trip, goal = this.#marks[n]!, from = trip.here, began = performance.now();
    if (!this.on) return false;
    trip.say = null;
    if (!calm.matches && from !== goal) await new Promise<void>((there) => {
      this.#free = there;
      this.#stage.travel = (now) => {
        const t = limit((now - began) / lasts);
        trip.here = between(from, goal, smooth(t));
        trip.far = Math.max(trip.far, trip.here);
        if (t === 1) there();
        return t < 1;
      };
      this.#stage.wake();
    });
    if (!this.on) return false;
    trip.here = goal;
    trip.far = Math.max(trip.far, goal);
    this.say(this.#stops[n]!.name, does);
    return true;
  }

  /** Says something where it is. */
  say(name: string, does: string) {
    this.#trip.say = { name, does };
    this.#stage.wake();
  }

  /** Nobody has answered, so it doesn't come back. */
  lose(name: string, does: string) {
    this.#trip.lost = true;
    this.say(name, does);
  }

  /** Stays where it is for a while. False means that it has ended. */
  async stay(ms: number): Promise<boolean> {
    if (this.on) await new Promise<void>((over) => { this.#free = over; setTimeout(over, ms); });
    return this.on;
  }

  end() {
    if (!this.on) return;
    this.on = false;
    this.#stage.travel = this.#stage.model.trip = null;
    this.#free?.();
    this.#stage.wake();
  }
}
