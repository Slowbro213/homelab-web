// Who answered this visitor, and when. Times are in milliseconds.

export type Mark = { at: number; lamp: string | null; ms: number };
export type Count = { asked: number; missed: number; dark: number; slowest: number };

export class Tape {
  marks: Mark[] = [];

  answer(at: number, lamp: string | null, ms: number) {
    this.marks.push({ at, lamp, ms });
  }

  forget(before: number) {
    this.marks = this.marks.filter((m) => m.at >= before);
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
