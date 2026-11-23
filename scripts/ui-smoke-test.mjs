/**
 * Headless smoke test for the built app (preview mode, no Supabase).
 * Verifies the routes still render, the booking entry points exist, there are
 * no console errors and no horizontal overflow on a phone width.
 */
import puppeteer from 'puppeteer-core';

const BASE = 'http://127.0.0.1:4190';
const CHROME = '/usr/bin/google-chrome';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` — ${detail}`}`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const page = await browser.newPage();
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => consoleErrors.push(error.message));

await page.setViewport({ width: 1440, height: 900 });

// Public landing page
await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
check('landing page renders', (await page.$eval('h1', (el) => el.textContent)).length > 3);

// Sign in with the bundled preview account
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
const email = await page.$('input[type="email"]');
await email.type('student@parkease.demo');
await page.type('input[type="password"]', 'ParkEase@123');
await Promise.all([
  page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
  page.click('button[type="submit"]'),
]);
await new Promise((resolve) => setTimeout(resolve, 800));
const afterLogin = page.url();
check('preview sign-in reaches the dashboard', afterLogin.includes('/app'), afterLogin);

// Dashboard
const bodyText = await page.$eval('body', (el) => el.innerText);
check('dashboard renders the search panel', /Welcome back/i.test(bodyText));

// Navigation contains the booking entry point
check('header exposes My bookings', /My bookings/i.test(bodyText));

// Parking details → Book a slot
await page.goto(`${BASE}/app/find`, { waitUntil: 'networkidle2' });
await new Promise((resolve) => setTimeout(resolve, 600));
const firstLink = await page.$('a[href^="/app/parking/"]');
check('parking list renders cards', Boolean(firstLink));

if (firstLink) {
  const href = await firstLink.evaluate((el) => el.getAttribute('href'));
  await page.goto(`${BASE}${href}`, { waitUntil: 'networkidle2' });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const detailsText = await page.$eval('body', (el) => el.innerText);
  check('parking details shows Book a slot', /Book a slot/i.test(detailsText));

  await page.goto(`${BASE}${href}/book`, { waitUntil: 'networkidle2' });
  await new Promise((resolve) => setTimeout(resolve, 900));
  const bookingText = await page.$eval('body', (el) => el.innerText);
  check(
    'booking page explains that it needs the live database',
    /Supabase project|preview|booking board could not load|Slot booking/i.test(bookingText),
    bookingText.slice(0, 160),
  );
}

// Mobile width: no horizontal overflow
await page.setViewport({ width: 390, height: 844 });
for (const path of ['/app', '/app/bookings', '/app/notifications']) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2' });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(`${path} has no horizontal overflow at 390px`, overflow <= 1, `overflow ${overflow}px`);
}

check('no console errors during the run', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));

await browser.close();

const failed = results.filter((row) => !row.ok);
console.log(`\n${results.length - failed.length}/${results.length} SMOKE CHECKS PASSED`);
process.exit(failed.length === 0 ? 0 : 1);
