// The page without JavaScript: all there is to read is there, and nothing that can't work.
export default async function ({ open, start, expect, picture }) {
  const [browser, { address }] = await Promise.all([open({ plain: true }), start()]);
  await Promise.all([[1440, 900], [390, 844]].map(async ([width, height]) => {
    const tab = await browser.open(width, height);
    await tab.go(address);
    const missing = "#link-text, #what, #took", firefox = !process.env.CHROMIUM;
    const said = firefox ? await tab.texts(missing) : await tab.run((all) => [...document.querySelectorAll(all)].map((e) => e.textContent), missing);
    expect(`${width}: places that say what's missing`, said.length, 3);
    for (const text of said) expect(`${width}: says what's missing`, text, /JavaScript/);
    // Firefox runs no functions in a page whose scripts are off, so it can't say what's visible.
    if (firefox) {
      expect(`${width}: no script ran`, await tab.texts("html.on"), []);
      return picture(tab, `${width}`, "document");
    }
    expect(`${width}: no script ran`, await tab.run(() => document.documentElement.classList.contains("on")), false);
    expect(`${width}: what can be pressed, and does nothing`, await tab.run(() => [...document.querySelectorAll("button, input[type=range]")].filter((e) => e.checkVisibility() && e.id !== "press").map((e) => e.id || e.textContent.trim())), []);
    expect(`${width}: plates on the map`, await tab.run(() => [...document.querySelectorAll(".about-part")].filter((e) => e.checkVisibility()).length === document.querySelectorAll("#wall .part").length), true);
    expect(`${width}: empty numbers`, await tab.run(() => [...document.querySelectorAll(".drums, .meter")].filter((e) => e.checkVisibility()).length), 0);
    expect(`${width}: sideways scrolling`, await tab.run(() => document.documentElement.scrollWidth <= innerWidth), true);
    await picture(tab, `${width}`, "document");
  }));
}
