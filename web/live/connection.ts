// The line to keyhole. It listens as long as somebody looks at the page, and if a
// stream can't get through it asks every now and then.
import { read, type Box, type Log, type Panel, type Words } from "./protocol.ts";
import type { Recording } from "./replay.ts";

export type News = {
  /** Whether keyhole answers. `null` until it's known. */
  there: boolean | null;
  panel: Panel | null;
  /** When the cluster was last looked at, in milliseconds of this computer's clock. */
  looked: number | null;
  /** How far keyhole's clock is ahead of this one, in milliseconds. */
  ahead: number;
  box: Box | null;
  /** When `box` arrived. Its times count from there. */
  boxAt: number;
  here: number | null;
  /** Keyhole answers, but has no line left for this visitor. There's news only now and then, and none about the box. */
  crowded: boolean;
  /** The newest few lines from the logs, and what has been written down about the last experiment. */
  log: Log | null;
  words: Words | null;
  /** What's being played while keyhole doesn't answer. The box is from there, too. */
  recording?: Recording;
};

/** After this long, a reading says nothing about now any more. */
export const tooOld = 5 * 60_000;
const askEvery = 15_000, tryStreamAgain = 60_000, giveUpHidden = 30_000;

export function isOld(news: News, now: number): boolean {
  return news.looked === null || now - news.looked > tooOld;
}

type Stream = Pick<EventSource, "addEventListener" | "close" | "readyState">;
type Outside = { stream: (url: string) => Stream; ask: (url: string) => Promise<string>; now: () => number };

const outside: Outside = {
  stream: (url) => new EventSource(url),
  ask: async (url) => {
    const answer = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!answer.ok) throw new Error(`${answer.status}`);
    return answer.text();
  },
  now: Date.now,
};

export class Connection {
  news: News = { there: null, panel: null, looked: null, ahead: 0, box: null, boxAt: 0, here: null, crowded: false, log: null, words: null };
  #address: string;
  #tell: (news: News) => void;
  #out: Outside;
  #stream: Stream | null = null;
  #timers = new Set<ReturnType<typeof setTimeout>>();
  #hiding: ReturnType<typeof setTimeout> | undefined;
  #on = false;

  constructor(address: string, tell: (news: News) => void, out: Outside = outside) {
    this.#address = address;
    this.#tell = tell;
    this.#out = out;
  }

  /** Says whether somebody looks at the page. Nobody needs news in a hidden tab. */
  watch(visible: boolean) {
    clearTimeout(this.#hiding);
    if (visible && !this.#on) {
      this.#on = true;
      this.#listen();
    } else if (!visible && this.#on) {
      this.#hiding = setTimeout(() => this.#stop(), giveUpHidden);
    }
  }

  #stop() {
    this.#on = false;
    this.#stream?.close();
    this.#stream = null;
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers.clear();
  }

  #later(ms: number, what: () => void) {
    const timer = setTimeout(() => { this.#timers.delete(timer); what(); }, ms);
    this.#timers.add(timer);
  }

  #listen() {
    const stream = this.#stream = this.#out.stream(`${this.#address}/live`);
    const on = (event: string, what: (text: string) => void) => stream.addEventListener(event, (e) => {
      if (this.#stream !== stream) return;
      this.news.crowded = false;
      what((e as MessageEvent<string>).data);
    });
    on("panel", (text) => this.#panel(text));
    on("box", (text) => {
      const box = read<Box>(text);
      if (box) this.#update({ there: true, box, boxAt: this.#out.now() });
    });
    on("log", (text) => {
      const log = read<Log>(text);
      if (log) this.#update({ there: true, log });
    });
    on("words", (text) => {
      const words = read<Words>(text);
      if (words) this.#update({ there: true, words });
    });
    on("company", (text) => {
      const here = (JSON.parse(text) as { here?: unknown }).here;
      this.#update({ there: true, here: typeof here === "number" ? here : null });
    });
    stream.addEventListener("error", () => {
      if (this.#stream !== stream) return;
      // Browsers try again by themselves, unless they got an answer that isn't a stream.
      if (stream.readyState === 2) {
        this.#stream = null;
        this.news = { ...this.news, box: null, here: null, crowded: true };
        this.#later(tryStreamAgain, () => this.#listen());
      }
      this.#ask();
    });
  }

  /** Asks once, and goes on asking for as long as there's no stream. */
  #ask() {
    this.#out.ask(`${this.#address}/panel`).then((text) => this.#panel(text), () => {
      if (this.#on) this.#update({ there: false, box: null, here: null });
    }).then(() => {
      if (this.#on && !this.#stream) this.#later(askEvery, () => { if (!this.#stream) this.#ask(); });
    });
  }

  #panel(text: string) {
    const panel = read<Panel>(text);
    if (!panel) return;
    const now = this.#out.now();
    this.#update({ there: true, panel, looked: panel.age === null ? null : now - panel.age * 1000, ahead: panel.now * 1000 - now });
  }

  #update(change: Partial<News>) {
    this.news = { ...this.news, ...change };
    this.#tell(this.news);
  }
}
