// The logs, as far as this page has them. While the homelab is off, there's a recording of them.
import { Journal, values } from "./lines.ts";
import { read, type Experiment, type Log, type LogLine, type Run } from "./protocol.ts";

/** What dev/record.mjs has written down: the newest lines at some time, and what was behind the experiments. */
export type Kept = { log: { at: number; lines: LogLine[] }; words: Partial<Record<Experiment, { copy?: true; lines: LogLine[] }>> };

type Ask = (address: string) => Promise<string>;

const fetched: Ask = async (address) => {
  const answer = await fetch(address, { signal: AbortSignal.timeout(10_000) });
  if (!answer.ok) throw new Error(`${answer.status}`);
  return answer.text();
};

const often = 15_000, soon = 5000, afterwards = 60_000;

/** What some lines say about the glass box from the beginning of an experiment until a while after it. */
export function around(lines: LogLine[], run: Pick<Run, "ms">, start: number): LogLine[] {
  const about = (line: LogLine) => line.part === "glovebox" || values(line).get("app")?.[0] === "glovebox";
  return lines.filter((line) => line.at >= start && line.at < start + run.ms + afterwards && about(line));
}

export class Logs {
  /** When lookout has read the logs last, in milliseconds of this computer's clock. It's `null` if it never has, and nothing until somebody knows. */
  looked: number | null | undefined;
  /** Whether keyhole has no logs to give away, although it answers. */
  lost = false;
  /** Whether the homelab is made up, and its lines as well. */
  pretend = false;
  kept: Kept | null = null;
  #address: string;
  #recording: string;
  #tell: (news: LogLine[]) => void;
  #ask: Ask;
  #journal = new Journal();
  /** Whether there may be lines that this page hasn't heard of. In the beginning, that's all of them. */
  #gap = true;
  #wanted = false;
  #there: boolean | null = null;
  #stream = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #asking = false;

  constructor(address: string, recording: string, tell: (news: LogLine[]) => void, ask: Ask = fetched) {
    this.#address = address;
    this.#recording = recording;
    this.#tell = tell;
    this.#ask = ask;
  }

  /** Whether it's a recording that everybody gets to see. Real lines don't get worse when the homelab goes away. */
  get recorded(): boolean { return this.#there === false && !this.#journal.lines.length; }
  /** The newest lines. */
  get lines(): LogLine[] { return this.recorded ? this.kept?.log.lines ?? [] : this.#journal.lines; }

  /** Says whether anybody looks at a place where lines can be read. */
  want(wanted: boolean) {
    this.#wanted = wanted;
    this.#next(0);
  }

  /** Says whether the homelab answers, and whether it says by itself what's new. */
  reach(there: boolean | null, stream: boolean) {
    if (there === this.#there && stream === this.#stream) return;
    [this.#there, this.#stream] = [there, stream];
    this.#next(0);
  }

  /** The newest few lines have come. */
  hear(log: Log, now = Date.now()): void {
    this.looked = log.age === null ? null : now - log.age * 1000;
    this.lost = false;
    this.pretend = !!log.pretend;
    const first = !this.#journal.lines.length, news = this.#journal.add(log.lines);
    // If this page knows none of them, there may be more.
    if (news.length && news.length === log.lines.length) this.#gap = true;
    this.#tell(first ? [] : news);
    this.#next(0);
  }

  /** Gets the recording once. */
  async keep(): Promise<Kept | null> {
    try {
      this.kept ??= JSON.parse(await this.#ask(this.#recording)) as Kept;
    } catch { /* then there's none */ }
    return this.kept;
  }

  /** What the logs say about an experiment, on top of what glove has told about it. */
  around(run: Run, start: number): LogLine[] { return around(this.#journal.lines, run, start); }

  #next(wait: number) {
    clearTimeout(this.#timer);
    if (!this.#wanted || this.#asking) return;
    const needed = this.#there ? this.#gap || !this.#stream : this.recorded && !this.kept;
    if (needed) this.#timer = setTimeout(() => void this.#all(), wait);
  }

  /** Asks for all lines that there are. */
  async #all() {
    this.#asking = true;
    if (this.#there) {
      const log = await this.#ask(`${this.#address}/log`).then((text) => read<Log>(text), () => null);
      if (log) {
        this.hear(log);
        this.#gap = false;
      } else {
        this.lost = true;
        this.#tell([]);
      }
    } else if (await this.keep()) this.#tell([]);
    this.#asking = false;
    this.#next(this.lost || !this.#there ? soon : often);
  }
}
