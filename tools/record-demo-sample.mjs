/**
 * Records the sample-plan demo video (source for docs/media/demo.gif):
 * load the NE-toilet sample, perform the engine's own top suggestion
 * (swap pooja and toilet) as live drags with the score HUD reacting,
 * then flip to Feng Shui with Y.
 *
 * Usage:
 *   npm i --no-save playwright && npx playwright install chromium
 *   npm run serve -w @vastu/web          # site on :8173
 *   node tools/record-demo-sample.mjs    # writes ./video/*.webm
 *   ffmpeg -ss 0.4 -i video/*.webm -vf "fps=14,scale=960:-1:flags=lanczos,\
 *     split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=\
 *     dither=bayer:bayer_scale=5" docs/media/demo.gif
 */
import { chromium } from 'playwright';

const PAGE_URL = 'http://localhost:8173/';
const OUT_DIR = './video/';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 800 } },
});
const page = await context.newPage();
page.on('dialog', (d) => void d.accept());
await page.goto(PAGE_URL);
await page.waitForSelector('#canvas');

// Synthetic cursor so the GIF shows what is doing the dragging.
await page.evaluate(() => {
  const c = document.createElement('div');
  c.id = 'fake-cursor';
  c.style.cssText =
    'position:fixed;width:16px;height:16px;border-radius:50%;' +
    'background:rgba(44,110,73,.9);border:2.5px solid #fff;' +
    'box-shadow:0 1px 5px rgba(0,0,0,.45);pointer-events:none;z-index:9999;' +
    'transform:translate(-50%,-50%);left:-40px;top:-40px';
  document.body.append(c);
  window.addEventListener(
    'mousemove',
    (e) => {
      c.style.left = `${e.clientX}px`;
      c.style.top = `${e.clientY}px`;
    },
    true,
  );
});

await page.waitForTimeout(600);
await page.selectOption('#sample-select', 'ne-toilet');
// Report debounce (300ms) + suggestion search; let the HUD and the
// "Swap pooja with toilet" suggestion render and sit for a beat.
await page.waitForTimeout(2200);

const center = async (selector) => {
  const box = await page.locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height };
};

/** Smooth drag with intermediate dwell so the live HUD visibly tracks. */
async function drag(from, to, steps = 22) {
  await page.mouse.move(from.x, from.y, { steps: 14 });
  await page.waitForTimeout(250);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // ease-in-out
    const e = t < 0.5 ? 2 * t * t : 1 - (1 - t) ** 2 * 2;
    await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    await page.waitForTimeout(28);
  }
  await page.mouse.up();
}

/**
 * Drag a room so its center lands exactly on `target`: after the animated
 * drag, measure the residual and correct it with quick invisible-scale
 * drags (pointer deltas can drift a few px over a long eased move).
 */
async function dragRoomTo(selector, target) {
  const from = await center(selector);
  await drag(from, target);
  for (let i = 0; i < 3; i++) {
    const at = await center(selector);
    const dx = target.x - at.x;
    const dy = target.y - at.y;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break;
    await page.mouse.move(at.x, at.y, { steps: 2 });
    await page.mouse.down();
    await page.mouse.move(at.x + dx / 2, at.y + dy / 2);
    await page.mouse.move(at.x + dx, at.y + dy);
    await page.mouse.up();
  }
}

// Room cells are all 30x30 plan units; derive the empty center cell's screen
// position from its neighbor (room-flex occupies the cell east of center).
const toilet = await center('[data-id="room-toilet"]');
const pooja = await center('[data-id="room-pooja"]');
const flex = await center('[data-id="room-flex"]');
const centerCell = { x: flex.x - flex.w, y: flex.y };

// Act 1: toilet into the Brahmasthana — fatal, watch the score crash.
await dragRoomTo('[data-id="room-toilet"]', centerCell);
await page.waitForTimeout(1500);

// Act 2: pooja into the vacated NE corner — its ideal zone.
await dragRoomTo('[data-id="room-pooja"]', { x: toilet.x, y: toilet.y });
await page.waitForTimeout(1300);

// Act 3: toilet from the center into the vacated NW — its preferred zone.
await dragRoomTo('[data-id="room-toilet"]', { x: pooja.x, y: pooja.y });
await page.waitForTimeout(600);

// Deselect (click empty canvas below the plan) so the closing frames are clean.
const parkX = pooja.x - pooja.w - 60;
const parkY = flex.y + 1.5 * flex.h + 60;
await page.mouse.move(parkX, parkY, { steps: 10 });
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(1400);

// Act 4: same plan, other tradition.
await page.keyboard.press('y');
await page.waitForTimeout(2400);

await page.screenshot({ path: './final-frame.png' });
await context.close();
await browser.close();
console.log('recorded');
