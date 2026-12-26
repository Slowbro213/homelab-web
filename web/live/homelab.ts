// The homelab, as far as this page can reach: what's in it, who answers, and what visitors may do to it.
import { Connection, type News } from "./connection.ts";
import { Logs } from "./logs.ts";
import { play, stop, type Played } from "./player.ts";
import { boxed } from "./pods.ts";
import { read, type Day, type Experiment, type Lamp, type Log, type LogLine, type Panel, type Run, type Verdict } from "./protocol.ts";
import { Runs, type Follower } from "./runs.ts";
import { Tape } from "./tape.ts";
import { path } from "./verdict.ts";
import { button, type Button } from "./words.ts";

export type Answer = { at: number; lamp: string | null; on: string; ms: number };

const quietly = 1000, closely = 250, seldom = 5000, patience = 6000, unreachable = "That didn't get through to my homelab.";

export class Homelab {
  tape = new Tape();
  logs: Logs;
  /** The run that this visitor has started. */
  mine: number | null = null;
  #address: string;
  #line: Connection;
  #played: (Played & { boxAt: number }) | null = null;
  #runs = new Runs(this.tape);
  #hearers: ((news: News) => void)[] = [];
  #answers: ((answer: Answer) => void)[] = [];
  #readers: ((news: LogLine[]) => void)[] = [];
  #log: Log | null = null;
  #reading = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #curious = false;
  #visible = false;
  #missed = 0;
  #day: { day: Day; asked: number } | null = null;
  #boxed: { panel: Panel | null; lamps: Lamp[] | null } = { panel: null, lamps: null };

  /** `lines` is where the recording of the logs is. */
  constructor(address: string, lines: string) {
    this.#address = address;
    this.logs = new Logs(address, lines, (news) => { for (const tell of this.#readers) tell(news); });
    this.#line = new Connection(address, ({ there, crowded, log }) => {
      // Nobody needs a recording any more.
      if (there && this.#played) { stop(); this.#played = null; }
      this.logs.reach(there, !crowded);
      if (log && log !== this.#log) this.logs.hear(this.#log = log);
      this.#tell();
    });
  }

  /** Where the three in the glass box say who they are. */
  get lamp(): string { return `${this.#address}/lamp`; }
  get news(): News { return this.#played ? { ...this.#line.news, ...this.#played } : this.#line.news; }
  /** Whether something is broken, or was a moment ago. */
  get open(): boolean { return this.#runs.open; }
  /** What's in the glass box. Without a line of their own, visitors see what the last look around has found. */
  get lamps(): Lamp[] | null {
    const { box, crowded, there, panel } = this.news;
    if (box || !there || !crowded) return box?.lamps ?? null;
    if (this.#boxed.panel !== panel) this.#boxed = { panel, lamps: boxed(panel) };
    return this.#boxed.lamps;
  }

  hear(what: (news: News) => void) { this.#hearers.push(what); what(this.news); }
  answered(what: (answer: Answer) => void) { this.#answers.push(what); }
  follow(who: Follower) { this.#runs.follow(who); }
  /** Tells about new lines in the logs, and about everything else that has changed there. */
  written(what: (news: LogLine[]) => void) { this.#readers.push(what); }

  /** Says whether anybody looks at the page. */
  watch(visible: boolean) {
    this.#visible = visible;
    this.#line.watch(visible);
    this.logs.want(visible && this.#reading);
    this.#next(0);
  }

  /** Says whether anybody looks at a place where questions can be seen. */
  ask(curious: boolean) {
    if (curious === this.#curious) return;
    this.#curious = curious;
    this.#next(0);
  }

  /** Says whether anybody looks at a place where all lines can be read. */
  read(curious: boolean) {
    if (curious === this.#reading) return;
    this.#reading = curious;
    this.logs.want(this.#visible && curious);
  }

  /** Everything that's been written down about a run, in the order in which it happened, and when that began. */
  words(run: Run): { start: number; lines: LogLine[] } {
    const { words } = this.#line.news, played = run.id < 0;
    const told = played ? this.logs.kept?.words[run.what]?.lines ?? [] : words?.run === run.id ? words.lines : [];
    const start = told.find((l) => l.kind === "glove.wish")?.at ?? run.at * 1000;
    return { start, lines: [...told, ...played ? [] : this.logs.around(run, start)].sort((a, b) => a.at - b.at) };
  }

  #tell() {
    const { news } = this;
    for (const hear of this.#hearers) hear(news);
    this.#runs.hear(news.box?.run ?? null, Date.now());
  }

  #next(wait: number) {
    clearTimeout(this.#timer);
    if (!this.#visible || !this.#curious && !this.open) return;
    this.#timer = setTimeout(() => void this.#ask(), wait);
  }

  /** Asks once which lamp is there, and tells everybody who wants to know. */
  async who(): Promise<Answer> {
    const at = Date.now();
    let lamp: string | null = null, on = "";
    try {
      const answer = await fetch(this.lamp, { cache: "no-store", signal: AbortSignal.timeout(3000) });
      const it = answer.ok ? await answer.json() as { lamp?: unknown; on?: unknown } : {};
      if (typeof it.lamp === "string" && typeof it.on === "string") [lamp, on] = [it.lamp, it.on];
    } catch { /* that's a no */ }
    const it = { at, lamp, on, ms: Date.now() - at };
    if (this.#visible && !this.#played) this.#answered(it);
    return it;
  }

  /** Asks for a lamp once in a while, and much more often while something is broken. */
  async #ask() {
    const at = Date.now();
    if (!this.#played) await this.who();
    this.#runs.giveUp(Date.now(), patience);
    this.#next(Math.max(20, (this.open ? closely : this.#missed > 10 ? seldom : quietly) - (Date.now() - at)));
  }

  #answered(answer: Answer) {
    this.#missed = answer.lamp ? 0 : this.#missed + 1;
    this.tape.answer(answer.at, answer.lamp, answer.ms);
    this.tape.forget(answer.at - 5 * 60_000);
    for (const tell of this.#answers) tell(answer);
    if (answer.lamp) this.#runs.answered(answer.at, Date.now());
  }

  button(what: Experiment): Button { return button(this.news, what, this.mine, Date.now()); }

  /** Really breaks something, or plays how that went another time. Returns what keyhole had against it, or nothing. */
  async press(what: Experiment): Promise<string> {
    if (this.#line.news.there === false) {
      void this.logs.keep().then(() => this.#tell());
      play(what, (played) => {
        this.#played = played && { ...played, boxAt: Date.now() };
        this.#tell();
        this.#next(played ? closely : 0);
      }, (lamp, ms) => this.#answered({ at: Date.now(), lamp, on: this.lamps?.find((l) => l.id === lamp)?.on ?? "", ms }));
      return "";
    }
    try {
      const answer = await fetch(`${this.#address}/box/${what}`, { method: "POST", signal: AbortSignal.timeout(15_000) });
      if (!answer.ok) return (await answer.text()).trim().slice(0, 200) || unreachable;
      this.mine = (await answer.json() as { id: number }).id;
      this.#next(0);
      return "";
    } catch {
      return unreachable;
    }
  }

  /** Shows a request to the guards. Returns what they say, or why they didn't get to see it. */
  async gate(switches: string[]): Promise<Verdict | string> {
    try {
      const answer = await fetch(`${this.#address}/gate/${path(switches)}`, { method: "POST", signal: AbortSignal.timeout(15_000) });
      const text = await answer.text();
      return answer.ok ? read<Verdict>(text) ?? unreachable : text.trim().slice(0, 200) || unreachable;
    } catch {
      return unreachable;
    }
  }

  /** The last 24 hours. There's something new in them every quarter of an hour. */
  async day(): Promise<Day | null> {
    if (this.#day && Date.now() - this.#day.asked < 15 * 60_000) return this.#day.day;
    try {
      const answer = await fetch(`${this.#address}/day`, { signal: AbortSignal.timeout(10_000) });
      const day = answer.ok ? read<Day>(await answer.text()) : null;
      if (day?.machines.length) this.#day = { day, asked: Date.now() };
    } catch { /* the one from before is better than none */ }
    return this.#day?.day ?? null;
  }
}
