// Turns a drawing into a logo for the page: one path on a grid of 24, with the edge around it
// along which it would be cut out of a sheet. The drawing makes blocks out of those.
//
//   node web/art/logos.mjs <name> <file.svg>...       needs Firefox
//
// Whatever is dark becomes ink, and whatever is white doesn't. If there's only a single path on
// a square grid, it stays as it is, because its curves are shorter than what's traced.
import { readFile, writeFile } from "node:fs/promises";
import { openFirefox } from "../checks/firefox.mjs";

/** Runs in the page, and returns the two paths. */
async function trace(text) {
  const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  const box = (svg.getAttribute("viewBox") ?? `0 0 ${svg.getAttribute("width")} ${svg.getAttribute("height")}`).split(/[ ,]+/).map(Number);
  const shapes = [...svg.querySelectorAll("path, rect, circle, ellipse, polygon, polyline, line")], only = shapes[0];
  const simple = shapes.length === 1 && only.localName === "path" && !only.closest("[transform], [stroke]") && box[0] === 0 && box[1] === 0 && box[2] === box[3];

  /** How much ink there is in each pixel of something that's drawn, from 0 to 1. */
  const inked = (size, draw) => {
    const c = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true });
    draw(c);
    const { data } = c.getImageData(0, 0, size, size);
    return Float32Array.from({ length: size * size }, (_, i) => data[i * 4 + 3] / 255 * (1 - data[i * 4] / 255));
  };

  /** The closed lines along which a field has a certain value, with more of it on their right. */
  const lines = (field, size, value) => {
    const at = (x, y) => x < 0 || y < 0 || x >= size || y >= size ? 0 : field[y * size + x], next = new Map(), key = ([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`;
    // Which sides of a square to connect, for every way in which its corners can be inside or outside.
    const ways = { 1: "BL", 2: "RB", 3: "RL", 4: "TR", 5: "TLBR", 6: "TB", 7: "TL", 8: "LT", 9: "BT", 10: "LBRT", 11: "RT", 12: "LR", 13: "BR", 14: "LB" };
    for (let y = -1; y < size; y++) for (let x = -1; x < size; x++) {
      const [a, b, c, d] = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)], way = ways[(a > value) * 8 + (b > value) * 4 + (c > value) * 2 + (d > value)] ?? "";
      const part = (p, q) => (value - p) / (q - p), side = { T: () => [x + part(a, b), y], R: () => [x + 1, y + part(b, c)], B: () => [x + part(d, c), y + 1], L: () => [x, y + part(a, d)] };
      for (let i = 0; i < way.length; i += 2) next.set(key(side[way[i]]()), side[way[i + 1]]());
    }
    const all = [];
    for (const [first] of next) {
      const line = [];
      for (let to, from = first; (to = next.get(from)); from = key(to)) { next.delete(from); line.push(to); }
      if (line.length > 2) all.push(line);
    }
    return all;
  };

  /** Leaves out every point that's hardly missed. */
  const thin = (line, by) => {
    const go = (from, to) => {
      const [[x1, y1], [x2, y2]] = [line[from % line.length], line[to % line.length]], long = Math.hypot(x2 - x1, y2 - y1);
      let far = by, at = 0;
      for (let i = from + 1; i < to; i++) {
        const [x, y] = line[i], off = long ? Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / long : Math.hypot(x - x1, y - y1);
        if (off > far) { far = off; at = i; }
      }
      return at ? [...go(from, at), ...go(at, to)] : [line[from]];
    };
    const far = line.reduce((best, [x, y], i) => Math.hypot(x - line[0][0], y - line[0][1]) > Math.hypot(line[best][0] - line[0][0], line[best][1] - line[0][1]) ? i : best, 0);
    return [...go(0, far), ...go(far, line.length)];
  };
  const area = (line) => line.reduce((sum, [x, y], i) => { const [a, b] = line[(i + 1) % line.length]; return sum + x * b - a * y; }, 0) / 2;
  const write = (line, digits) => {
    let [x, y] = [0, 0];
    const step = (to) => { const n = [+(to[0] - x).toFixed(digits), +(to[1] - y).toFixed(digits)]; x += n[0]; y += n[1]; return n.map((v) => `${v}`.replace(/^(-?)0\./, "$1.")).join(" ").replace(" -", "-"); };
    return `m${step(line[0])}l${line.slice(1).map(step).join(" ").replaceAll(" -", "-")}z`;
  };

  let ink, rule = "nonzero", draw;
  if (simple) {
    ink = only.getAttribute("d");
    draw = (c) => { c.scale(24 / box[2], 24 / box[2]); c.fill(new Path2D(ink)); };
  } else {
    const size = 1600, picture = new Image(), paint = async (w) => {
      svg.setAttribute("width", w); svg.setAttribute("height", w);
      picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
      await picture.decode();
    };
    await paint(size);
    const small = inked(size, (c) => c.drawImage(picture, 0, 0, size, size));
    let [left, top, right, bottom] = [size, size, 0, 0];
    small.forEach((v, i) => { if (v > 0.5) { const x = i % size, y = Math.floor(i / size); left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1); } });
    // Once more, as big as it can be
    const zoom = (size - 8) / Math.max(right - left, bottom - top), unit = 24 / (size - 8);
    await paint(size * zoom);
    const big = inked(size, (c) => c.drawImage(picture, size / 2 - (left + right) / 2 * zoom, size / 2 - (top + bottom) / 2 * zoom, size * zoom, size * zoom));
    ink = lines(big, size, 0.5).map((line) => line.map(([x, y]) => [(x + 0.5 - size / 2) * unit + 12, (y + 0.5 - size / 2) * unit + 12]))
      .filter((line) => Math.abs(area(line)) > 0.03).map((line) => write(thin(line, 0.03), 2).replace(/^m/, "M")).join("");
    rule = "evenodd";
    draw = (c) => c.fill(new Path2D(ink), rule);
  }

  // The edge grows out of the ink until all of it is one piece, and then goes back most of the way. That closes what's narrow.
  const size = 560, unit = 40 / size, field = inked(size, (c) => { c.scale(1 / unit, 1 / unit); c.translate(8, 8); draw(c); });
  const away = (from) => {
    // How far each pixel is from the nearest one that counts, squared: first along the columns, then along the rows.
    const far = Float64Array.from({ length: size * size }, (_, i) => from(i) ? 0 : 1e9), spots = new Int32Array(size), ends = new Float64Array(size + 1), out = new Float64Array(size);
    const pass = (start, step) => {
      const get = (i) => far[start + i * step];
      let k = 0;
      spots[0] = 0; ends[0] = -1e9; ends[1] = 1e9;
      for (let q = 1; q < size; q++) {
        let s;
        do { const r = spots[k]; s = (get(q) + q * q - get(r) - r * r) / (2 * (q - r)); } while (s <= ends[k] && --k >= 0);
        spots[++k] = q; ends[k] = s; ends[k + 1] = 1e9;
      }
      k = 0;
      for (let q = 0; q < size; q++) { while (ends[k + 1] < q) k++; out[q] = (q - spots[k]) ** 2 + get(spots[k]); }
      for (let q = 0; q < size; q++) far[start + q * step] = out[q];
    };
    for (let x = 0; x < size; x++) pass(x, size);
    for (let y = 0; y < size; y++) pass(y * size, 1);
    return far;
  };
  const out = away((i) => field[i] > 0.5);
  for (let grown = 3.2; grown < 9; grown += 0.6) {
    const back = away((i) => out[i] > (grown / unit) ** 2), edges = lines(back.map(Math.sqrt), size, (grown - 1.25) / unit).filter((line) => area(line) < -40 || area(line) > 40);
    const outer = edges.toSorted((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
    // Everything else has to be a hole in it.
    if (edges.some((line) => line !== outer && Math.sign(area(line)) === Math.sign(area(outer)))) continue;
    const points = thin(outer, 0.06 / unit).map(([x, y]) => [(x + 0.5) * unit - 20, (y + 0.5) * unit - 20]);
    return { ink, rule, unit: simple ? box[2] : 24, edge: write(area(points) < 0 ? points.reverse() : points, 1).replace(/^m/, "M") };
  }
  throw new Error("it's in too many pieces");
}

const args = process.argv.slice(2), browser = await openFirefox();
try {
  const tab = await browser.open(400, 300);
  await tab.go("data:text/html,<!doctype html><title>logos</title>");
  for (let i = 0; i < args.length; i += 2) {
    const { ink, rule, unit, edge } = await tab.run(trace, await readFile(args[i + 1], "utf8"));
    const file = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -14 28 28"><path d="${edge}"/><path transform="translate(-12 -12)${unit === 24 ? "" : ` scale(${+(24 / unit).toFixed(5)})`}"${rule === "nonzero" ? "" : ` fill-rule="${rule}"`} d="${ink}"/></svg>\n`;
    await writeFile(new URL(`logos/${args[i]}.svg`, import.meta.url), file);
    console.log(args[i], file.length);
  }
} finally { await browser.close(); }
