// The same as firefox.mjs, for Chromium and its own protocol.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Tab as Same, sleep } from "./firefox.mjs";

const codes = { Tab: 9, Enter: 13, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

export async function openChromium(program, { calm = false, plain = false } = {}) {
  const profile = await mkdtemp(join(tmpdir(), "chromium-"));
  // It leaves some files behind each time, so they go where they're removed with the rest.
  const chromium = spawn(program, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-background-networking", "--password-store=basic", ...(calm ? ["--force-prefers-reduced-motion"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, TMPDIR: profile } });
  const exited = new Promise((resolve) => chromium.once("exit", resolve));
  const close = async () => {
    chromium.kill();
    await exited;
    // Its helpers may go on writing for a moment.
    do {
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
      await sleep(50);
    } while (existsSync(profile));
  };
  try {
    const address = await new Promise((resolve, reject) => {
      let output = "";
      chromium.once("error", reject);
      exited.then(() => reject(new Error(`Chromium closed by itself:\n${output}`)));
      setTimeout(() => reject(new Error(`Chromium didn't start:\n${output}`)), 30_000).unref();
      chromium.stderr.on("data", (data) => {
        output += data;
        const found = output.match(/DevTools listening on (ws:\S+)/);
        if (found) resolve(found[1]);
      });
    });
    const { send, once } = await connect(address);
    return {
      close,
      async open(width, height, density = 1) {
        const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true });
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
        const tab = new Tab((method, params) => send(method, params, sessionId), (event) => once(event, sessionId));
        await tab.send("Page.enable");
        await tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: density, mobile: false });
        await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true });
        if (plain) await tab.send("Emulation.setScriptExecutionDisabled", { value: true });
        return tab;
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error(`couldn't connect to ${address}`)); });
  const waiting = new Map(), events = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, sessionId } = JSON.parse(data);
    if (method) {
      const key = `${sessionId} ${method}`;
      for (const tell of events.get(key) ?? []) tell();
      events.delete(key);
      return;
    }
    const { resolve, reject } = waiting.get(id) ?? {};
    waiting.delete(id);
    if (error) reject?.(new Error(error.message)); else resolve?.(result);
  };
  socket.onclose = () => { for (const { reject } of waiting.values()) reject(new Error("Chromium closed")); };
  return {
    send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      waiting.set(++last, { resolve, reject });
      socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    }),
    once: (method, sessionId) => new Promise((resolve) => {
      const key = `${sessionId} ${method}`;
      events.set(key, [...events.get(key) ?? [], resolve]);
    }),
  };
}

class Tab extends Same {
  constructor(send, once) {
    super(send, null);
    this.send = send;
    this.once = once;
  }

  async resize(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }

  async go(url) {
    const loaded = this.once("Page.loadEventFired");
    const { errorText } = await this.send("Page.navigate", { url });
    if (errorText) throw new Error(`${url}: ${errorText}`);
    await loaded;
  }

  async before(code, ...values) {
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${code})(...${JSON.stringify(values)})` });
  }

  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value === undefined ? undefined : JSON.parse(result.value);
  }

  async press(key, duration = 0) {
    const text = { Enter: "\r", Space: " " }[key] ?? (key.length === 1 ? key : undefined);
    const event = { key: key === "Space" ? " " : key, code: key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0) };
    await this.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...event });
    await sleep(duration);
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  }

  async click(x, y) {
    const at = { x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1 };
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
  }

  async hover(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(x), y: Math.round(y) });
  }

  async drag(x, y, toX, toY) {
    const mouse = (type, t, buttons) => this.send("Input.dispatchMouseEvent", { type, x: Math.round(x + (toX - x) * t), y: Math.round(y + (toY - y) * t), button: "left", buttons, clickCount: 1 });
    await mouse("mouseMoved", 0, 0);
    await mouse("mousePressed", 0, 1);
    for (let i = 1; i <= 10; i++) { await sleep(20); await mouse("mouseMoved", i / 10, 1); }
    await sleep(120);
    await mouse("mouseReleased", 1, 0);
  }

  async close() {
    await this.send("Page.close");
  }

  async picture(path, origin = "viewport") {
    const { data } = await this.send("Page.captureScreenshot", { captureBeyondViewport: origin === "document" });
    const image = Buffer.from(data, "base64");
    if (path) await writeFile(path, image);
    return image;
  }
}
