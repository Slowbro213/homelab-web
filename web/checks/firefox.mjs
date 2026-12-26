// Runs Firefox without a window and controls it with WebDriver BiDi, for the
// other checks in this folder.
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export { sleep };

// Names for the keys that don't type anything.
const keys = {
  Tab: "\uE004", Enter: "\uE007", Shift: "\uE008", Escape: "\uE00C", Space: " ",
  ArrowLeft: "\uE012", ArrowUp: "\uE013", ArrowRight: "\uE014", ArrowDown: "\uE015",
};

/**
 * Starts a Firefox with its own empty profile. With `calm`, its owner has asked for
 * less motion, and with `plain`, for no scripts. Only one of its windows gets key presses, so checks that type need one each.
 */
export async function openFirefox({ calm = false, plain = false } = {}) {
  // Without a window there's no graphics card either, and up to ten of these draw at the same time. So each draws half as often.
  const prefs = { "layout.frame_rate": 30, ...(calm && { "ui.prefersReducedMotion": 1 }), ...(plain && { "javascript.enabled": false }) };
  const profile = await mkdtemp(join(tmpdir(), "firefox-"));
  const lines = Object.entries(prefs).map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});\n`);
  await writeFile(join(profile, "user.js"), lines.join(""));
  // Port 0 lets the system pick a free one, which Firefox then prints.
  const firefox = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port=0"], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = new Promise((resolve) => firefox.once("exit", resolve));
  const close = async () => {
    firefox.kill();
    await exited;
    await rm(profile, { recursive: true, force: true });
  };
  try {
    const address = await new Promise((resolve, reject) => {
      let output = "";
      firefox.once("error", reject);
      exited.then(() => reject(new Error(`Firefox closed by itself:\n${output}`)));
      setTimeout(() => reject(new Error(`Firefox didn't start:\n${output}`)), 30_000).unref();
      firefox.stderr.on("data", (data) => {
        output += data;
        const found = output.match(/WebDriver BiDi listening on (ws:\S+)\s/);
        if (found) resolve(found[1]);
      });
    });
    const send = await connect(address);
    await send("session.new", { capabilities: {} });
    return {
      send,
      close,
      /** Opens a window of its own, of the given size in CSS pixels, or a tab in front of another one. */
      async open(width, height, density = 1, behind = null) {
        const { context } = await send("browsingContext.create", behind ? { type: "tab", referenceContext: behind.context } : { type: "window" });
        await send("browsingContext.setViewport", { context, viewport: { width, height }, devicePixelRatio: density });
        return new Tab(send, context);
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

// The WebSocket in Node 22 runs out of random numbers after 4096 messages in all. It goes on
// without them, and Firefox hangs up, because that isn't allowed.
let left = 4096;

/** Connects and returns a function that sends a command and waits for its result. */
async function connect(address) {
  const socket = new WebSocket(`${address}/session`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error(`couldn't connect to ${address}`)); });
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const { resolve, reject } = waiting.get(message.id) ?? {};
    waiting.delete(message.id);
    if (message.type === "error") reject?.(new Error(`${message.error}: ${message.message}`));
    else resolve?.(message.result);
  };
  socket.onclose = () => { for (const { reject } of waiting.values()) reject(new Error("Firefox closed")); };
  return (method, params = {}) => new Promise((resolve, reject) => {
    if (left-- <= 0) throw new Error("that's more messages than Node can send in one go: run fewer checks at once");
    waiting.set(++last, { resolve, reject });
    socket.send(JSON.stringify({ id: last, method, params }));
  });
}

export class Tab {
  constructor(send, context) {
    this.send = (method, params) => send(method, { context, ...params });
    this.context = context;
  }

  async resize(width, height) {
    await this.send("browsingContext.setViewport", { viewport: { width, height } });
  }

  async go(url, wait = "complete") {
    await this.send("browsingContext.navigate", { url, wait });
  }

  /** The texts of all elements that match. This works without JavaScript, too. */
  async texts(selector) {
    const { nodes } = await this.send("browsingContext.locateNodes", { locator: { type: "css", value: selector }, serializationOptions: { maxDomDepth: 9 } });
    const text = ({ value }) => value.nodeValue ?? (value.children ?? []).map(text).join("");
    return nodes.map(text);
  }

  /** Runs a function in every page from now on, before the page's own scripts. */
  async before(code, ...values) {
    const functionDeclaration = `() => (${code})(...${JSON.stringify(values)})`;
    await this.send("script.addPreloadScript", { functionDeclaration, contexts: [this.context], context: undefined });
  }

  /** Runs a function in the page and returns its result, which has to fit in JSON. */
  run(code, ...values) {
    return this.evaluate(`(async () => JSON.stringify(await (${code})(...${JSON.stringify(values)})))()`);
  }

  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send("script.evaluate", { expression, target: { context: this.context }, awaitPromise: true, userActivation: true });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return result.value === undefined ? undefined : JSON.parse(result.value);
  }

  /** Waits until a function in the page returns something, and returns that. The page looks for itself, 20 times in a second. */
  async until(code, ...values) {
    for (const end = Date.now() + 8000; Date.now() < end;) {
      const result = await this.evaluate(`(async () => {
        for (const end = performance.now() + 1000; performance.now() < end; await new Promise((next) => setTimeout(next, 50))) {
          const result = await (${code})(...${JSON.stringify(values)});
          if (result) return JSON.stringify(result);
        }
      })()`);
      if (result) return result;
    }
    throw new Error(`gave up waiting for ${code} ${JSON.stringify(values)}`);
  }

  /** Presses a key and lets go after a while, given in milliseconds. */
  async press(key, duration = 0) {
    const value = keys[key] ?? key;
    await this.act("key", {}, { type: "keyDown", value }, { type: "pause", duration }, { type: "keyUp", value });
  }

  async click(x, y, pointerType = "mouse") {
    await this.act("pointer", { parameters: { pointerType } },
      { type: "pointerMove", x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 });
  }

  /** Moves the mouse somewhere. */
  async hover(x, y) {
    await this.act("pointer", { parameters: { pointerType: "mouse" } }, { type: "pointerMove", x: Math.round(x), y: Math.round(y) });
  }

  /** Holds something and pulls it sideways, or wherever. */
  async drag(x, y, toX, toY) {
    await this.act("pointer", { parameters: { pointerType: "mouse" } },
      { type: "pointerMove", x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button: 0 },
      { type: "pointerMove", x: Math.round(toX), y: Math.round(toY), duration: 200 }, { type: "pause", duration: 120 }, { type: "pointerUp", button: 0 });
  }

  /** Clicks the first element that matches and contains the text, in the middle of its first line, once it doesn't move any more. */
  async clickOn(selector, text = "", pointerType = "mouse") {
    const { x, y } = await this.until(async (selector, text) => {
      const found = [...document.querySelectorAll(selector)].find((e) => e.textContent.includes(text) && e.checkVisibility());
      if (!found) return null;
      let box = found.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight) {
        found.scrollIntoView({ block: "center", behavior: "instant" });
        box = found.getBoundingClientRect();
      }
      if (document.getAnimations().some(({ playState, effect }) => playState === "running" && effect.target.contains(found))) return null;
      await new Promise(requestAnimationFrame);
      const now = found.getBoundingClientRect();
      // Between the lines of a link that wraps, a click would miss it.
      const { x, y, width, height } = [...found.getClientRects()].find((line) => line.width && line.height) ?? now;
      return now.x === box.x && now.y === box.y ? { x: x + width / 2, y: y + height / 2 } : null;
    }, selector, text);
    await this.click(x, y, pointerType);
  }

  /** Picks a file in the first input that matches. */
  async pick(selector, path) {
    const { result } = await this.send("script.evaluate", {
      expression: `document.querySelector(${JSON.stringify(selector)})`, target: { context: this.context }, awaitPromise: false,
    });
    await this.send("input.setFiles", { element: { sharedId: result.sharedId }, files: [path] });
  }

  async act(type, extra, ...actions) {
    await this.send("input.performActions", { actions: [{ type, id: `${type}-${extra.parameters?.pointerType ?? "1"}`, ...extra, actions }] });
  }

  async close() {
    await this.send("browsingContext.close");
  }

  async picture(path, origin = "viewport") {
    const { data } = await this.send("browsingContext.captureScreenshot", { origin });
    const image = Buffer.from(data, "base64");
    if (path) await writeFile(path, image);
    return image;
  }
}
