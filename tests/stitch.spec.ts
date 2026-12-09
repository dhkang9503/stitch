import { test, expect, devices, type Page } from '@playwright/test';
import { beatSeconds, chart, countInSeconds, directions } from '../src/pattern';

declare global {
  interface Window {
    stitchMonitor: {
      context?: AudioContext;
      when: number;
      offset: number;
      starts: number;
      maxActive: number;
      active: Set<AudioBufferSourceNode>;
    };
  }
}

async function monitor(page: Page, frameMs?: number) {
  await page.addInitScript(({ frameMs }) => {
    const monitor = { when: 0, offset: 0, starts: 0, maxActive: 0, active: new Set<AudioBufferSourceNode>() };
    window.stitchMonitor = monitor;
    const prototype = AudioBufferSourceNode.prototype;
    const originalStart = prototype.start;
    const originalStop = prototype.stop;
    prototype.start = function (this: AudioBufferSourceNode, when = 0, offset = 0, duration?: number) {
      if (this.context instanceof AudioContext && (this.buffer?.duration ?? 0) > 20) {
        window.stitchMonitor.context = this.context;
        monitor.when = when;
        monitor.offset = offset;
        monitor.starts++;
        monitor.active.add(this);
        monitor.maxActive = Math.max(monitor.maxActive, monitor.active.size);
        this.addEventListener('ended', () => monitor.active.delete(this), { once: true });
      }
      if (duration === undefined) originalStart.call(this, when, offset);
      else originalStart.call(this, when, offset, duration);
    };
    prototype.stop = function (this: AudioBufferSourceNode, when = 0) {
      monitor.active.delete(this);
      originalStop.call(this, when);
    };
    if (frameMs) {
      window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), frameMs);
    }
  }, { frameMs });
}

async function atBeat(page: Page, beat: number, offsetMs = 0, key?: string) {
  await page.evaluate(async ({ target, offsetMs, key }) => {
    const monitor = window.stitchMonitor;
    const context = monitor.context!;
    const time = monitor.when - monitor.offset + target + offsetMs / 1000;
    await new Promise<void>((resolve, reject) => {
      const deadline = performance.now() + 3500;
      function wait() {
        const stamp = context.getOutputTimestamp();
        const now = performance.now();
        const audible = stamp.contextTime && stamp.performanceTime != null &&
          Math.abs(stamp.performanceTime - now) < 500
          ? stamp.contextTime + (now - stamp.performanceTime) / 1000
          : context.currentTime - context.baseLatency - (context.outputLatency || 0);
        const remainingMs = (time - audible) * 1000;
        if (remainingMs <= 0) {
          if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
          resolve();
        } else if (now > deadline) {
          reject(new Error('Song timestamp was not reached'));
        } else {
          setTimeout(wait, Math.min(25, remainingMs));
        }
      }
      wait();
    });
  }, { target: countInSeconds + beat * beatSeconds, offsetMs, key });
}

async function begin(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.stitchMonitor.starts)).toBe(1);
}

const fabric = (page: Page) => page.locator('canvas');
const capture = process.env.STITCH_SCREENSHOTS === '1';

test('desktop pointer playthrough reveals the embroidery and retry replaces playback', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await monitor(page);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('heading', { name: 'STITCH' })).toBeVisible();
  if (capture) await page.screenshot({ path: 'docs/screenshots/home-desktop.png' });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.stitchMonitor.starts)).toBe(1);

  const box = (await fabric(page).boundingBox())!;
  const x = box.x + box.width * 0.56;
  const y = box.y + box.height * 0.54;
  for (const [beat, cue] of chart.entries()) {
    if (cue.kind === 'swipe') {
      await atBeat(page, beat, -90);
      await page.mouse.move(x, y);
      await page.mouse.down();
    }
    await atBeat(page, beat);
    if (cue.kind === 'tap') await page.mouse.click(x, y);
    else {
      const [dx, dy] = directions[cue.direction].vector;
      await page.mouse.move(x + dx * 48, y + dy * 48);
      await page.mouse.up();
    }
    // Capture a partly revealed pattern between its scheduled inputs.
    if (capture && beat === 42) {
      await page.screenshot({ path: 'docs/screenshots/play-desktop.png' });
    }
  }
  await expect(page.getByRole('heading', { name: 'Celestial Whale' })).toBeVisible();
  await expect(page.locator('#max-combo')).toHaveText('64');
  // Browser input travels through the automation protocol. Exact grading is covered by unit tests.
  const score = (await page.locator('#score').textContent())!;
  const accuracy = (await page.locator('#accuracy').textContent())!;
  expect(Number(score.replaceAll(',', ''))).toBeGreaterThanOrEqual(98_000);
  expect(parseFloat(accuracy)).toBeGreaterThanOrEqual(98);
  if (capture) {
    await page.screenshot({ path: 'docs/screenshots/result-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'docs/screenshots/result-mobile.png' });
  }
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect.poll(() => page.evaluate(() => window.stitchMonitor.starts)).toBe(2);
  expect(await page.evaluate(() => window.stitchMonitor.maxActive)).toBe(1);
  await expect(page.locator('#combo')).toHaveText('00');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Home' }).click();
  await page.reload();
  await expect(page.locator('#best')).toHaveText(score);
  expect(errors).toEqual([]);
});

test('mobile touch classifies threshold crossing and rejects a wrong pull direction', async ({ browser }) => {
  const { defaultBrowserType: _defaultBrowserType, ...mobile } = devices['iPhone 13'];
  const context = await browser.newContext(mobile);
  try {
    const page = await context.newPage();
    await monitor(page);
    if (capture) {
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: 'docs/screenshots/home-mobile.png', scale: 'css' });
    }
    await begin(page);
    const session = await context.newCDPSession(page);
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) => {
      await session.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
    };
    await atBeat(page, 0);
    await page.touchscreen.tap(140, 320);
    await page.touchscreen.tap(140, 320);
    if (capture) await page.screenshot({ path: 'docs/screenshots/play-mobile.png', scale: 'css' });
    await atBeat(page, 1, -130);
    await touch('touchStart', 140, 320);
    await touch('touchMove', 155, 320);
    await atBeat(page, 1);
    await touch('touchMove', 180, 320);
    await touch('touchMove', 210, 321);
    await touch('touchEnd');
    await expect(page.locator('#combo')).toHaveText('02');
    await expect(page.locator('#stitched')).toHaveText('01');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await atBeat(page, 2);
    await page.touchscreen.tap(240, 390);
    await atBeat(page, 3, -90);
    await touch('touchStart', 240, 390);
    await atBeat(page, 3);
    await touch('touchMove', 191, 390);
    await touch('touchEnd');
    await expect(page.locator('#feedback')).toHaveText('miss');
    await expect(page.locator('#combo')).toHaveText('00');
    await expect(page.locator('#stitched')).toHaveText('01');
  } finally {
    await context.close();
  }
});

test('delayed animation frames leave audio judgment and interruptions in sync', async ({ page }) => {
  await monitor(page, 420);
  await begin(page);
  // Keep this test about browser frame cadence, independent of input protocol latency.
  await atBeat(page, 0, 0, 'Space');
  await atBeat(page, 1, 0, 'ArrowRight');
  // A slow frame can skip the temporary combo display as the next beat expires.
  await expect(page.locator('#stitched')).toHaveText('01');
  await page.evaluate(() => window.stitchMonitor.context!.suspend());
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('Audio was interrupted.')).toBeVisible();
  expect(await page.evaluate(() => window.stitchMonitor.active.size)).toBe(0);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => page.evaluate(() => window.stitchMonitor.starts)).toBe(2);
  expect(await page.evaluate(() => window.stitchMonitor.offset)).toBeGreaterThan(countInSeconds);
  await expect(page.locator('#stitched')).toHaveText('01');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => window.stitchMonitor.active.size)).toBe(0);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText('The game was paused when this tab went into the background.')).toBeVisible();
});

test('layout stays within bounds and sound and offset persist on reload', async ({ page }) => {
  await monitor(page);
  await page.goto('/');
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 568, height: 320 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    const box = (await fabric(page).boundingBox())!;
    expect(box.x).toBeGreaterThan(0);
    expect(box.x + box.width).toBeLessThan(viewport.width);
    const button = (await page.getByRole('button', { name: 'Play', exact: true }).boundingBox())!;
    expect(button.y + button.height).toBeLessThan(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  }
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Sound' }).uncheck();
  const offset = page.getByRole('slider', { name: 'Timing offset' });
  await offset.press('End');
  await offset.press('ArrowLeft');
  await expect(page.locator('#offset-value')).toHaveText('+155 ms');
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('switch', { name: 'Sound' })).not.toBeChecked();
  await expect(offset).toHaveValue('155');
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.stitchMonitor.starts)).toBe(1);
  const cue = (await page.locator('.play-score').boundingBox())!;
  expect(cue.y + cue.height).toBeLessThan(320);
  await atBeat(page, 0, 155);
  await page.keyboard.press('Space');
  await expect(page.locator('#feedback')).toHaveText('perfect');
});
