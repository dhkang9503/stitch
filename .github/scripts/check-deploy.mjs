import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const url = process.argv[2];
if (!url) throw new Error('Pass the URL of the deployed STITCH game.');

const html = await readFile('dist/index.html', 'utf8');
const entry = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1];
if (!entry) throw new Error('The verified build does not contain a Vite JavaScript entry point.');

const browser = await chromium.launch({
  executablePath: process.env.STITCH_CHROMIUM_PATH,
});

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // Give Cloudflare time to propagate the exact build verified by CI.
  await expect.poll(async () => {
    const response = await page.request.get(url, { timeout: 5000 });
    if (response.status() !== 200) return `HTTP ${response.status()}`;
    return (await response.text()).includes(`src="${entry}"`) ? 'ready' : 'older build';
  }, { timeout: 45_000, intervals: [1000, 3000, 5000] }).toBe('ready');

  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'STITCH', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Afterlight', exact: true })).toBeVisible();
  await expect.poll(
    () => page.locator('progress').evaluate(progress => progress.value),
    { timeout: 15_000 },
  ).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  console.log('HTTP 200, verified build served, and gameplay progressed after the count-in.');
} finally {
  await browser.close();
}
