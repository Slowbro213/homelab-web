// What's written on the recorder's paper: which lamps were on, and who answered this
// visitor. Times are in milliseconds.
import type { Lamp } from "./protocol.ts";

export type Band = { socket: number; state: Lamp["state"]; from: number; to: number | null };
export type Mark = { at: number; lamp: string | null; ms: number };
export type Note = { at: number; text: string };
export type Count = { asked: number; missed: number; dark: number; slowest: number };

export class Tape {
  bands: Band[] = [];
  marks: Mark[] = [];
  notes: Note[] = [];

  /** Draws on from here with what's in the sockets now. */
  lamps(sockets: (Lamp | null)[], at: number) {
    for (const [socket, lamp] of sockets.entries()) {
      const last = this.bands.findLast((b) => b.socket === socket && b.to === null);
      if (last?.state === lamp?.state) continue;
      if (last) last.to = at;
      if (lamp) this.bands.push({ socket, state: lamp.state, from: at, to: null });
    }
  }

  /** The pens are up: from here on, nobody knows. */
  lift(at: number) {
    for (const band of this.bands) band.to ??= at;
  }

  answer(at: number, lamp: string | null, ms: number) {
    this.marks.push({ at, lamp, ms });
  }

  note(at: number, text: string) {
    this.notes.push({ at, text });
  }

  forget(before: number) {
    this.bands = this.bands.filter((b) => b.to === null || b.to >= before);
    this.marks = this.marks.filter((m) => m.at >= before);
    this.notes = this.notes.filter((n) => n.at >= before);
  }

  /** How a visitor fared between two moments. `dark` is the longest time from one question
      without an answer to another one, with none answered in between. */
  count(from: number, to: number): Count {
    const marks = this.marks.filter((m) => m.at >= from && m.at <= to);
    let dark = 0, since: number | null = null;
    for (const mark of marks) {
      since = mark.lamp === null ? since ?? mark.at : null;
      if (since !== null) dark = Math.max(dark, mark.at - since);
    }
    const answered = marks.filter((m) => m.lamp !== null);
    return { asked: marks.length, missed: marks.length - answered.length, dark, slowest: Math.max(0, ...answered.map((m) => m.ms)) };
  }
}
