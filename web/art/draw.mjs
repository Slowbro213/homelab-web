// Takes the pictures that the page can't draw by itself: the icon for phones, the preview
// that other sites show next to a link, and a still one for whoever doesn't allow
// JavaScript. They're committed, so this only has to run again when the look has changed.
//
//   node web/art/draw.mjs        needs what web/checks/run.mjs needs
import { readFile, writeFile } from "node:fs/promises";
import { openFirefox, sleep } from "../checks/firefox.mjs";
import { build, settle, start, stop } from "../checks/homelab.mjs";

const here = (name) => new URL(name, import.meta.url);

await build();
// With less motion, no question is on its way through the drawing.
const [browser, { address }] = await Promise.all([openFirefox({ calm: true }), start()]);
const snap = async (tab, name, format) => {
  const { data } = await tab.send("browsingContext.captureScreenshot", { origin: "viewport", format });
  await writeFile(here(name), Buffer.from(data, "base64"));
};

async function icon() {
  const tab = await browser.open(180, 180);
  const drawing = (await readFile(here("icon.svg"), "utf8")).replace("<svg ", '<svg style="position:fixed;inset:25px;width:130px" ');
  await tab.go(`data:text/html,${encodeURIComponent(`<body style="margin:0;background:#fff">${drawing}`)}`);
  await snap(tab, "icon.png", { type: "image/png" });
}

async function preview() {
  const tab = await browser.open(1200, 630);
  await settle(tab, address);
  await tab.run(() => {
    // It's looked at much smaller, and nothing in it can be pressed.
    for (const e of document.querySelectorAll("#status, #contents-key, .start .keys")) e.remove();
    // It may be wider than its column, but the column stays as it is.
    Object.assign(document.querySelector(".start").style, { marginRight: "-150px", translate: "0 6px" });
    const headline = document.querySelector(".start h1");
    headline.innerText = "Two old laptops\nrun everything\nI host.";
    headline.style.fontSize = "66px";
    Object.assign(document.querySelector(".start p").style, { marginTop: "26px", fontSize: "29px", maxWidth: "14.8em" });
    document.querySelector("#model").style.translate = "0 14px";
  });
  await sleep(500);
  await snap(tab, "preview.jpg", { type: "image/jpeg", quality: 0.88 });
}

async function still() {
  const tab = await browser.open(1440, 900, 1.25);
  await settle(tab, address);
  const { size, data } = await tab.run(async () => {
    const canvas = document.querySelector("#model"), { width, height } = canvas, { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0, i = 3; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) if (data[i] > 8) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
    }
    const cut = new OffscreenCanvas(right - left + 1, bottom - top + 1);
    cut.getContext("2d").drawImage(canvas, -left, -top);
    const blob = await cut.convertToBlob({ type: "image/webp", quality: 0.82 });
    return { size: `${cut.width}×${cut.height}`, data: new Uint8Array(await blob.arrayBuffer()).toBase64() };
  });
  await writeFile(here("still.webp"), Buffer.from(data, "base64"));
  console.log(`still.webp is ${size}. That has to be in start.html as well.`);
}

try {
  await Promise.all([icon(), preview(), still()]);
} finally {
  await browser.close();
  await stop();
}
