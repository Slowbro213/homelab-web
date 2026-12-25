// Finds ways for the lines on the map. They run along the tiles, share as much of the
// way as they can, and never run through a block.

/** A rectangle of tiles. */
export type Block = { x: number; y: number; w: number; h: number };
/** The corners of a line, in tiles. The first and the last one are where it touches something. */
export type Way = { x: number; y: number }[];

const directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }] as const;
const forTurning = 0.6, forSharing = 5;

export class Wall {
  readonly width: number;
  readonly height: number;
  #closed: Uint8Array;
  #taken: Uint8Array;

  constructor(width: number, height: number, blocks: Block[]) {
    this.width = width;
    this.height = height;
    this.#closed = new Uint8Array(width * height);
    this.#taken = new Uint8Array(width * height);
    for (const b of blocks) {
      for (let y = Math.max(0, b.y); y < Math.min(height, b.y + b.h); y++) this.#closed.fill(1, y * width + Math.max(0, b.x), y * width + Math.min(width, b.x + b.w));
    }
  }

  /** The free tiles next to a block, and which way it is from there. */
  #around(b: Block): Map<number, number> {
    const found = new Map<number, number>();
    const add = (x: number, y: number, towards: number) => {
      const at = y * this.width + x;
      if (x >= 0 && y >= 0 && x < this.width && y < this.height && !this.#closed[at] && !found.has(at)) found.set(at, towards);
    };
    for (let y = b.y; y < b.y + b.h; y++) { add(b.x - 1, y, 0); add(b.x + b.w, y, 2); }
    for (let x = b.x; x < b.x + b.w; x++) { add(x, b.y - 1, 1); add(x, b.y + b.h, 3); }
    return found;
  }

  /** Connects a block with others. Every way starts at the block, or where it leaves another way. */
  connect(from: Block, to: Block[]): (Way | null)[] {
    const ways = new Array<Way | null>(to.length).fill(null);
    const left = new Map(to.map((block, i) => [i, this.#around(block)]));
    const start = this.#around(from);
    const tree = new Set<number>();
    while (left.size > 0) {
      const found = this.#search(tree, start, left);
      if (!found) break;
      left.delete(found.target);
      for (const at of found.tiles) tree.add(at);
      ways[found.target] = this.#corners(found.tiles, found.first, found.last);
    }
    for (const at of tree) this.#taken[at] = 1;
    return ways;
  }

  /** Looks for the nearest target, from the block itself or from any way that's already there. */
  #search(tree: Set<number>, start: Map<number, number>, targets: Map<number, Map<number, number>>) {
    const size = this.width * this.height;
    const cost = new Float64Array(size * 4).fill(Infinity), before = new Int32Array(size * 4).fill(-1);
    const queue = new Queue();
    const offer = (state: number, price: number, from: number) => {
      if (price >= cost[state]!) return;
      cost[state] = price;
      before[state] = from;
      queue.push(state, price);
    };
    for (const [at, towards] of start) offer(at * 4 + (towards + 2) % 4, 1 + this.#price(at), -1);
    for (const at of tree) for (let d = 0; d < 4; d++) offer(at * 4 + d, 0, -1);
    for (let state = queue.pop(); state !== undefined; state = queue.pop()) {
      const at = state >> 2, heading = state & 3, price = cost[state]!;
      for (const [target, around] of targets) {
        const towards = around.get(at);
        if (towards === undefined) continue;
        const tiles = [at];
        let first = state;
        for (let s = before[state]!; s >= 0; s = before[s]!) { tiles.push(s >> 2); first = s; }
        tiles.reverse();
        const origin = start.get(tiles[0]!);
        return { target, tiles, last: towards, first: tree.has(first >> 2) || origin === undefined ? null : origin };
      }
      const x = at % this.width, y = (at - x) / this.width;
      for (const [d, step] of directions.entries()) {
        const nx = x + step.x, ny = y + step.y, next = ny * this.width + nx;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height || this.#closed[next] || (d + 2) % 4 === heading) continue;
        offer(next * 4 + d, price + 1 + this.#price(next) + (d === heading ? 0 : forTurning), state);
      }
    }
    return null;
  }

  #price(at: number) {
    return this.#taken[at] ? forSharing : 0;
  }

  /** `first` and `last` are the directions to the blocks at both ends. A way that begins at another one has no first. */
  #corners(tiles: number[], first: number | null, last: number): Way {
    const way: Way = tiles.map((at) => ({ x: at % this.width + 0.5, y: Math.floor(at / this.width) + 0.5 }));
    const edge = (p: { x: number; y: number }, d: number) => ({ x: p.x + directions[d]!.x / 2, y: p.y + directions[d]!.y / 2 });
    if (first !== null) way.unshift(edge(way[0]!, first));
    way.push(edge(way.at(-1)!, last));
    return way.filter((p, i) => {
      const a = way[i - 1], b = way[i + 1];
      return !a || !b || !(a.x === p.x && p.x === b.x || a.y === p.y && p.y === b.y);
    });
  }
}

/** What's cheapest comes out first. */
class Queue {
  #items: { state: number; price: number }[] = [];

  push(state: number, price: number) {
    const items = this.#items;
    let i = items.push({ state, price }) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]!.price <= price) break;
      items[i] = items[parent]!;
      i = parent;
    }
    items[i] = { state, price };
  }

  pop(): number | undefined {
    const items = this.#items, top = items[0], last = items.pop();
    if (!top || !last) return undefined;
    if (items.length > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= items.length) break;
        if (child + 1 < items.length && items[child + 1]!.price < items[child]!.price) child++;
        if (items[child]!.price >= last.price) break;
        items[i] = items[child]!;
        i = child;
      }
      items[i] = last;
    }
    return top.state;
  }
}

/** Draws a way with round corners, for the `d` of an SVG path. */
export function draw(way: Way, tile: number, radius: number): string {
  const p = way.map(({ x, y }) => ({ x: x * tile, y: y * tile }));
  let d = `M${p[0]!.x} ${p[0]!.y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1]!, b = p[i]!, c = p[i + 1]!;
    const near = (q: { x: number; y: number }) => {
      const length = Math.hypot(q.x - b.x, q.y - b.y), r = Math.min(radius, length / 2);
      return `${b.x + (q.x - b.x) / length * r} ${b.y + (q.y - b.y) / length * r}`;
    };
    d += `L${near(a)}Q${b.x} ${b.y} ${near(c)}`;
  }
  return `${d}L${p.at(-1)!.x} ${p.at(-1)!.y}`;
}
