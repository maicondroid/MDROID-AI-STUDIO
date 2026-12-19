import { chromium } from "playwright-core";
import { images, stopImages } from "../src/images.mjs";
import assert from "node:assert/strict";
const entries = (await images("info")).history;
const item = entries.find(
  (x) =>
    x.config.mode === "Criação" &&
    x.config.prompt.startsWith("portrait photograph of an adult"),
);
const cut = entries.find((x) => x.config.mode === "Remover fundo");
const photo = await images("read", item);
const transparent = await images("read", cut);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage();
  const mask = await p.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < data.data.length; i += 4) {
      const value = data.data[i + 3] < 30 ? 255 : 0;
      data.data.set([value, value, value, 255], i);
    }
    ctx.putImageData(data, 0, 0);
    return c.toDataURL();
  }, transparent);
  await images("generate", {
    ...item.config,
    photo,
    mask,
    mode: "Máscara",
    prompt:
      "a photograph of green hills, trees and mountains, blue sky, landscape, daylight",
    steps: 8,
  });
  const output = (await images("info")).history[0];
  console.log(output.file);
  const edited = await images("read", output);
  const counts = await p.evaluate(
    async (sources) => {
      const [a, b, m] = await Promise.all(
        sources.map(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, c.width, c.height).data;
        }),
      );
      let kept = 0,
        changed = 0,
        max = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.max(
          ...[0, 1, 2].map((k) => Math.abs(a[i + k] - b[i + k])),
        );
        if (!m[i]) {
          kept++;
          max = Math.max(max, d);
        } else if (d > 10) changed++;
      }
      return { kept, changed, max };
    },
    [photo, edited, mask],
  );
  console.log(counts);
  assert(counts.kept > 1000 && counts.changed > 1000 && counts.max === 0);
} finally {
  stopImages();
  await browser.close();
}
