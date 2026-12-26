// Follows what somebody does to the glass box, from the button until this visitor gets answers again.
import type { Run, Step } from "./protocol.ts";
import type { Count, Tape } from "./tape.ts";

export type Follower = {
  begin?: (run: Run) => void;
  step?: (step: Step, run: Run) => void;
  /** All is well again, and somebody has answered since. */
  end?: (run: Run, count: Count) => void;
};

type Followed = { run: Run; told: number; began: number; over: number | null; ended: boolean };

export class Runs {
  #tape: Tape;
  #followers: Follower[] = [];
  #now: Followed | null = null;
  #looked = false;

  constructor(tape: Tape) { this.#tape = tape; }

  follow(who: Follower) { this.#followers.push(who); }

  /** Whether a run is still going on for this visitor. */
  get open(): boolean { return this.#now !== null && !this.#now.ended; }

  /** Tells what's new in the last run. One that was over before anybody looked isn't told. */
  hear(run: Run | null, at: number) {
    const first = !this.#looked;
    this.#looked = true;
    if (!run) return;
    if (run.id !== this.#now?.run.id) {
      this.#now = { run, told: 0, began: at - run.ms, over: null, ended: first && run.done };
      if (this.#now.ended) return;
      for (const f of this.#followers) f.begin?.(run);
    }
    const now = this.#now;
    if (now.ended) return;
    now.run = run;
    const news = run.steps.slice(now.told);
    now.told = run.steps.length;
    for (const step of news) for (const f of this.#followers) f.step?.(step, run);
    if (run.done) now.over ??= at;
  }

  /** Somebody has answered a question that was asked at some time. */
  answered(asked: number, at: number) {
    if (this.#now?.over != null && asked >= this.#now.over) this.#end(at);
  }

  /** Nobody has answered for long enough. */
  giveUp(at: number, patience: number) {
    if (this.#now?.over != null && at - this.#now.over > patience) this.#end(at);
  }

  #end(at: number) {
    const now = this.#now!;
    if (now.ended) return;
    now.ended = true;
    const count = this.#tape.count(now.began, at);
    for (const f of this.#followers) f.end?.(now.run, count);
  }
}
