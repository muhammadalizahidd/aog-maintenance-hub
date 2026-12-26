import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { packId, signIn } from './helpers.ts';

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const GREEN = 'rgb(244, 246, 242)', NAVY = 'rgb(248, 245, 239)', DARK = 'rgb(11, 19, 30)';

test('theme: chosen from the top bar, kept after a reload, and changed back', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due'); expect(await bg(page)).toBe(GREEN);
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Navy and gold', exact: true }).click(); expect(await bg(page)).toBe(NAVY);
  await page.getByRole('menuitemradio', { name: 'Navy and gold, dark' }).click(); expect(await bg(page)).toBe(DARK);
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); expect(await bg(page)).toBe(DARK);
  await expect(page.locator('body')).toHaveCSS('font-family', /^"Instrument Sans Variable"/); await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /^"Instrument Serif"/); await expect(page.locator('td .ref').first()).toHaveCSS('font-family', /^"JetBrains Mono"/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#080e17');
  // Printed packs look the same in every theme.
  await page.emulateMedia({ media: 'print' }); expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim())).toBe('#13201a'); await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'Theme' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Navy and gold, dark' })).toBeChecked();
  await page.getByRole('menuitemradio', { name: 'Racing green' }).click(); expect(await bg(page)).toBe(GREEN);
});
test('theme: on a phone it is in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 }); await signIn(page, 'Sam Whitlock', '/dashboard');
  await page.getByRole('button', { name: 'Open menu' }).click(); await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Navy and gold, dark' }).click(); expect(await bg(page)).toBe(DARK);
  // The icon of the current shortcut is dark on gold, not gold on gold.
  await expect(page.locator('nav[aria-label="Shortcuts"] a[aria-current] svg')).toHaveCSS('color', 'rgb(16, 28, 44)');
});
for (const theme of ['navy', 'navy-dark']) for (const size of [{ width: 1366, height: 650 }, { width: 390, height: 664 }]) test(`theme: ${theme} has readable contrast and fits on every screen at ${size.width}px`, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme); await page.setViewportSize(size);
  const bad: string[] = [], check = async (where: string) => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(200); await page.evaluate(() => document.fonts.ready); if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(`${where}: wider than the screen`); for (const v of (await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()).violations) for (const n of v.nodes) bad.push(`${where}: ${n.target} ${n.any[0]?.message.slice(0, 150)}`); };
  await page.goto('/'); await check('front page');
  await page.getByRole('button', { name: 'Sign in' }).click(); await check('sign in');
  await signIn(page, 'Helen Marsh', '/dashboard');
  const pack = `/packs/${await packId(page, 'WP-1042')}`;
  for (const url of ['/dashboard', '/due', '/packs', pack, `/packs/${await packId(page, 'WP-1043')}`, '/documents', '/progress', '/progress?view=team', '/review?tab=qa', '/review?tab=defects', '/reports', '/reports?tab=audit', '/aircraft', '/people', `${pack}/print`]) { await page.goto(url); await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible(); await check(url); }
  await page.goto('/due'); await page.getByRole('button', { name: 'Add due item' }).click(); await check('form');
  await page.goto(pack); await page.getByRole('button', { name: /Brake wear/ }).first().click(); await check('task');
  expect(bad).toEqual([]);
});
