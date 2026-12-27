import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fill, signIn } from './helpers.ts';

test('mobile page: the whole app works in the phone, from sign-in to a saved record and sign-out', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  expect((await page.goto('/mobile'))!.headers()['x-frame-options']).toBe('SAMEORIGIN');
  const app = page.frameLocator('iframe'), title = (name: string) => expect(app.getByRole('banner').getByRole('heading', { level: 1, name })).toBeVisible();
  const inner = () => page.frames()[1]!;
  await app.getByRole('button', { name: 'Sign in' }).click();
  await app.getByRole('button', { name: /Helen Marsh/ }).click();
  await title('Dashboard'); await expect(app.getByRole('navigation', { name: 'Shortcuts' })).toBeVisible();
  expect(await inner().evaluate(() => [innerWidth, document.documentElement.clientWidth])).toEqual([375, 375]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([]);

  // Every screen opens from the menu.
  for (const name of ['Due list', 'Work packs', 'Documents', 'Progress', 'Review', 'Reports', 'Aircraft', 'People', 'Dashboard']) { await app.getByRole('button', { name: 'Open menu' }).click(); await app.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name }).click(); await title(name); }

  // A record made in the phone is saved.
  await app.getByRole('button', { name: 'Open menu' }).click(); await app.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Aircraft' }).click(); await title('Aircraft');
  await app.getByRole('button', { name: 'Add aircraft' }).click();
  const form = app.getByRole('dialog', { name: 'Add aircraft' });
  await fill(form, { Registration: 'G-MV01', 'Aircraft type': 'Merrow 180', 'Serial number': 'MV-1', 'Flight hours': '10', 'Flight cycles': '5' });
  await form.getByRole('button', { name: 'Add aircraft' }).click(); await expect(app.locator('[data-toasts]').getByText('G-MV01 added')).toBeVisible();
  const made = (await (await page.request.get('/api/v1/aircraft?q=G-MV01')).json()).rows; expect(made).toHaveLength(1);
  expect((await page.request.delete(`/api/v1/aircraft/${made[0].id}`)).ok()).toBe(true);

  // A reload returns to the same screen.
  await app.getByRole('navigation', { name: 'Shortcuts' }).getByRole('link', { name: 'Packs' }).click(); await title('Work packs');
  await page.reload(); await title('Work packs'); expect(page.url()).toMatch(/\/mobile$/);

  // The page around the phone follows the theme chosen inside it.
  await app.getByRole('button', { name: 'Open menu' }).click(); await app.getByRole('button', { name: 'Theme' }).click(); await app.getByRole('menuitemradio', { name: 'Navy and gold', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'navy');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await expect(app.getByRole('dialog')).toHaveCount(0);

  await app.getByRole('banner').getByRole('button', { name: 'Helen Marsh' }).click(); await app.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(app.getByRole('button', { name: 'Open the system' }).first()).toBeVisible(); expect(page.url()).toMatch(/\/mobile$/);
  expect(errors).toEqual([]);
});
test('mobile page: opens at the current screen, and Full site returns to the phone\'s screen', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/documents');
  await page.getByRole('link', { name: 'Mobile view' }).click();
  const app = page.frameLocator('iframe'); await expect(app.getByRole('banner').getByRole('heading', { name: 'Documents' })).toBeVisible();
  await app.getByRole('navigation', { name: 'Shortcuts' }).getByRole('link', { name: 'Due' }).click(); await expect(app.getByRole('banner').getByRole('heading', { name: 'Due list' })).toBeVisible();
  await page.getByRole('link', { name: 'Full site' }).click(); await expect(page).toHaveURL(/\/due$/); await expect(page.locator('iframe')).toHaveCount(0);
});
test('mobile page: a mouse can drag the key figures sideways', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due'); await page.goto('/mobile');
  const app = page.frameLocator('iframe'); await expect(app.getByRole('banner')).toBeVisible();
  await page.frames()[1]!.goto('/due'); await expect(app.getByRole('banner').getByRole('heading', { name: 'Due list' })).toBeVisible();
  const row = app.locator('main .no-bar').first(), box = (await row.boundingBox())!;
  await page.mouse.move(box.x + 280, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 40, { steps: 6 }); await page.mouse.up();
  await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeGreaterThan(100);
  expect(page.frames()[1]!.url()).toMatch(/\/due$/);
});
test('mobile page: a real phone gets the site itself', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 }); await page.goto('/mobile');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible(); await expect(page.locator('iframe')).toHaveCount(0); expect(new URL(page.url()).pathname).toBe('/');
});
test('mobile page: the phone keeps its shape and fits in every window', async ({ page }) => {
  await page.goto('/'); await page.getByRole('banner').getByRole('link', { name: 'Mobile view' }).click();
  const app = page.frameLocator('iframe'); await expect(app.getByRole('button', { name: 'Sign in' })).toBeVisible();
  for (const [width, height] of [[1280, 665], [1920, 1080], [2560, 1440], [1024, 768], [820, 1180], [600, 900], [1366, 500]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => { const b = (await page.locator('[data-phone]').boundingBox())!, link = (await page.getByRole('link', { name: 'Full site' }).boundingBox())!; return { shape: (b.height / b.width).toFixed(2), inside: b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, big: b.height > height * 0.8 || b.height > 1000 || b.width > width * 0.6, clear: b.x >= link.x + link.width || b.y >= link.y + link.height, scrolls: await page.evaluate(() => document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth) }; }, { message: `${width} by ${height}` }).toEqual({ shape: '2.06', inside: true, big: true, clear: true, scrolls: false });
  }
});
