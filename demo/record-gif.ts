// Records demo/demo.gif, the animation in the README, from demo/interactive.html.
// Needs Playwright with Chromium (resolvable from this directory or NODE_PATH)
// and ffmpeg on PATH; neither is a dependency of this package.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const page = fileURLToPath(new URL("./interactive.html", import.meta.url));
const output = fileURLToPath(new URL("./demo.gif", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "tfdv-gif-"));

type Box = { x: number; y: number; width: number; height: number };
type Locator = { boundingBox(): Promise<Box>; scrollIntoViewIfNeeded(): Promise<void> };

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
await p.goto(`file://${page}`);

// Playwright does not draw the mouse pointer, so draw one that follows it.
await p.addStyleTag({
  content: "#tfdv-cursor{position:fixed;z-index:99999;width:18px;height:18px;border-radius:50%;background:rgba(255,80,80,.55);border:2px solid #c00;pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px}#tfdv-cursor.down{width:12px;height:12px}",
});
await p.evaluate(() => {
  const c = document.createElement("div");
  c.id = "tfdv-cursor";
  document.body.appendChild(c);
  addEventListener("mousemove", (e) => { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px`; }, true);
  addEventListener("mousedown", () => c.classList.add("down"), true);
  addEventListener("mouseup", () => c.classList.remove("down"), true);
});
await p.mouse.move(480, 300);

// Lossless screenshots in a loop instead of Playwright's video recording:
// the video's compression noise changes every frame and makes the GIF large.
const frames: [string, number][] = [];
let recording = true;
const t0 = Date.now();
const loop = (async () => {
  for (let i = 0; recording; i++) {
    const file = join(work, `${String(i).padStart(5, "0")}.png`);
    await p.screenshot({ path: file });
    frames.push([file, Date.now() - t0]);
  }
})();

const wait = (ms: number) => p.waitForTimeout(ms);
const moveTo = async (loc: Locator) => {
  const b = await loc.boundingBox();
  await p.mouse.move(b.x + Math.min(b.width / 2, 60), b.y + b.height / 2, { steps: 20 });
};
const click = async (loc: Locator) => {
  await moveTo(loc);
  await wait(200);
  await p.mouse.down();
  await p.mouse.up();
};
const scroll = async (dy: number, steps = 20) => {
  for (let i = 0; i < steps; i++) {
    await p.mouse.wheel(0, dy / steps);
    await wait(25);
  }
};

await wait(1800);
// Filter by operation
await click(p.locator("button.tfdv-c-replace"));
await wait(1200);
await click(p.locator("button.tfdv-c-replace"));
await wait(600);
// Filter by address and open a resource
const search = p.locator("input[type=search]");
await click(search);
await p.keyboard.type("aws_instance", { delay: 90 });
await wait(1000);
const web = p.locator("summary", { hasText: "aws_instance.web" });
await web.scrollIntoViewIfNeeded();
await click(web);
await wait(800);
await scroll(300);
await wait(2200);
// Show all attributes
await scroll(-300);
await wait(300);
await click(p.getByText("Show all attributes"));
await wait(800);
await scroll(350);
await wait(2000);
await scroll(-350);
await wait(300);
await click(p.getByText("Show all attributes"));
await wait(500);
// Clear the filter and expand everything
await click(search);
await p.keyboard.press("Control+A");
await p.keyboard.press("Backspace");
await wait(700);
await click(p.getByRole("button", { name: "Expand all" }));
await wait(800);
await scroll(900, 40);
await wait(1500);

recording = false;
await loop;
await browser.close();

// Each screenshot lasts until the next one was taken; the last one 1.5s.
let list = "";
frames.forEach(([file, at], i) => {
  const next = i + 1 < frames.length ? frames[i + 1][1] : at + 1500;
  list += `file '${file}'\nduration ${(next - at) / 1000}\n`;
});
list += `file '${frames[frames.length - 1][0]}'\n`;
writeFileSync(join(work, "list.txt"), list);

execFileSync("ffmpeg", [
  "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"),
  "-vf", "fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
  output,
], { stdio: "inherit" });
rmSync(work, { recursive: true, force: true });
console.log(`${frames.length} frames -> ${output}`);
