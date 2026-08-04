/**
 * Records the real-home demo (source for docs/media/drafted-demo.gif):
 * import a traced plan, highlight the NE-bathroom violation from the rule
 * table, then perform the engine's top suggestion for BOTH systems —
 * rotate north +90° — live in north mode, and flip to Feng Shui.
 *
 * The choreography (VR-C5 highlight, six 15° steps) was staged for the
 * Drafted.ai-generated home this repo's demo GIF uses; pass another
 * plancore JSON as argv[2] and adjust the beats to taste.
 *
 * Usage:
 *   npm i --no-save playwright && npx playwright install chromium
 *   npm run serve -w @vastu/web
 *   node tools/record-demo-import.mjs [plan.plancore.json]
 */
import { chromium } from 'playwright';

const PAGE_URL = 'http://localhost:8173/';
const PLAN = process.argv[2] ?? 'Untitled-plan.plancore.json';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: './video/', size: { width: 1280, height: 800 } },
});
const page = await context.newPage();
page.on('dialog', (d) => void d.accept());
await page.goto(PAGE_URL);
await page.waitForSelector('#canvas');

// Synthetic cursor so pointer actions are legible in the GIF.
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

// Act 1: import the Drafted-generated, hand-traced plan.
await page.setInputFiles('#file-import', PLAN);
// Report debounce + suggestion search; let the scores and the
// "Rotate north by +90 degrees" suggestion render and breathe.
await page.waitForTimeout(2600);

// Act 2: click the toilet rule in the report — the NE bathroom lights up.
const ruleRow = page.locator('.rule-row', { hasText: 'VR-C5' });
await ruleRow.scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
const rowBox = await ruleRow.boundingBox();
await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2, { steps: 12 });
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(1600);
// Back to the top of the report so the gauges are visible for the rotation.
await page.evaluate(() => document.getElementById('sidebar').scrollTo({ top: 0, behavior: 'smooth' }));
await page.waitForTimeout(700);

// Act 3: the top suggestion in BOTH systems — rotate north +90°.
// Park the cursor by the compass, enter north mode, six 15° steps.
const needle = await page.locator('#north-widget').boundingBox();
await page.mouse.move(needle.x + needle.width / 2, needle.y + needle.height + 12, { steps: 10 });
await page.keyboard.press('n');
await page.waitForTimeout(500);
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Shift+ArrowRight');
  await page.waitForTimeout(520);
}
await page.keyboard.press('n'); // leave north mode
await page.waitForTimeout(1500);

// Act 4: same home, other tradition.
await page.keyboard.press('y');
await page.waitForTimeout(2400);

await page.screenshot({ path: './final-drafted.png' });
await context.close();
await browser.close();
console.log('recorded');
