// Starts this site next to a homelab that's made up, as often as somebody needs one.
import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { sleep } from "./firefox.mjs";

const here = fileURLToPath(new URL("../..", import.meta.url));
const keyhole = resolve(process.env.KEYHOLE ?? join(here, "../../Gitea/keyhole"));
const run = promisify(execFile);
const running = new Set();
let folder;

/** Builds the site's server, and the program in keyhole's repo that makes up a homelab. */
export async function build() {
  folder = await mkdtemp(join(tmpdir(), "homelab-web-"));
  await Promise.all([
    run("go", ["build", "-o", join(folder, "site"), "./cmd/site"], { cwd: here }),
    run("go", ["build", "-o", join(folder, "pretend"), "./cmd/pretend"], { cwd: keyhole }),
  ]);
}

// Below the ports that the system hands out by itself.
let last = 20_000 + Math.floor(Math.random() * 10_000);

async function port() {
  for (;;) {
    const port = ++last, server = createServer();
    const free = await new Promise((tell) => { server.once("error", () => tell(false)); server.listen(port, "localhost", () => server.close(() => tell(true))); });
    if (free) return port;
  }
}

function begin(program, args, env = {}) {
  const child = spawn(join(folder, program), args, { env: { ...process.env, ...env }, stdio: "ignore", cwd: here });
  running.add(child);
  child.once("exit", () => running.delete(child));
  return child;
}

/**
 * Starts the site, and a homelab in one of pretend's states: healthy, degraded, stale,
 * unknown or tour. With "away", there's none.
 */
export async function start(state = "healthy") {
  const [site, visitors, lamps] = await Promise.all([port(), port(), port()]);
  const address = `http://localhost:${site}`;
  const children = [begin("site", ["serve", "-addr", `localhost:${site}`, "-keyhole", `http://localhost:${visitors}`, "-lamps", `http://localhost:${lamps}`])];
  if (state !== "away") children.push(begin("pretend", [state], { ORIGINS: address, ADDR: `localhost:${visitors}`, LAMPS_ADDR: `localhost:${lamps}` }));
  for (let tries = 0; ; tries++) {
    // It's there once somebody has looked at the homelab for the first time.
    const up = state === "away" ? await fetch(address).then((r) => r.ok, () => false)
      : await fetch(`http://localhost:${visitors}/panel`, { headers: { Origin: address, "CF-Connecting-IP": `192.0.2.${tries}` } }).then((r) => r.json()).then((panel) => panel.parts.length > 0, () => false);
    if (up) break;
    if (tries > 400) throw new Error(`the site with a ${state} homelab didn't start`);
    await sleep(50);
  }
  return { address, keyhole: `http://localhost:${visitors}`, stop: () => children.forEach((c) => c.kill()) };
}

/** Opens the page, and waits until it knows how the homelab is and has been taken apart. */
export async function settle(tab, address) {
  await tab.go(address);
  await tab.until(async () => {
    await document.fonts.ready;
    return document.querySelector("#status").dataset.state !== "unknown" && performance.now() > 2800;
  });
}

/** Goes to a chapter without the way in between. */
export async function chapter(tab, id) {
  await tab.run((id) => {
    document.documentElement.style.scrollBehavior = "auto";
    document.getElementById(id).scrollIntoView();
  }, id);
}

/** Waits until nothing in the drawing moves. Where questions are on their way, that never happens. */
export async function still(tab) {
  await tab.until(async () => {
    const canvas = document.querySelector("#model"), before = canvas.toDataURL();
    await new Promise((next) => setTimeout(next, 200));
    return canvas.toDataURL() === before;
  });
}

export async function stop() {
  for (const child of running) child.kill();
  if (folder) await rm(folder, { recursive: true, force: true });
}
