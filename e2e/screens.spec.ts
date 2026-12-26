import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { packId, signIn } from './helpers.ts';

const SCREENS: [string, string][] = [['Helen Marsh', '/dashboard'], ['George Lane', '/dashboard'], ['Helen Marsh', '/due'], ['Helen Marsh', '/packs'], ['Helen Marsh', 'WP-1043'], ['Helen Marsh', 'WP-1042'], ['Ruth Calder', 'WP-1040'], ['Sam Whitlock', '/progress'], ['Helen Marsh', '/progress?view=table'], ['Helen Marsh', '/progress?view=team'], ['Helen Marsh', '/documents'], ['Ruth Calder', '/review?tab=defects'], ['Sam Whitlock', '/review?tab=handovers'], ['George Lane', '/reports'], ['George Lane', '/reports?tab=audit'], ['Helen Marsh', '/aircraft'], ['Helen Marsh', '/people']];
for (const [who, url] of SCREENS) test(`${url} for ${who} fits, has key figures and is accessible`, async ({ page }) => {
  await signIn(page, who, '/');
  await page.goto(url.startsWith('WP') ? `/packs/${await packId(page, url)}` : url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await over()).toBeLessThanOrEqual(0);
  await expect(page.getByRole('list', { name: 'Key figures' }).getByRole('listitem').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'About this screen' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/[Dd]emo|undefined|NaN/);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([]);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect.poll(over, { timeout: 3_000 }).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(over, { timeout: 3_000 }).toBeLessThanOrEqual(0);
});
test('the main path works by keyboard', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due?q=propeller&planned=no');
  await page.getByRole('checkbox', { name: /MP-61-501/ }).focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Create work pack' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('the front page shows the revision rule, is accessible and fits a phone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open the system' }).first()).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Publish revision 15' }).click();
  await expect(page.getByText('WP-1042 cannot close. 3 tasks need review.')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([]);
  for (let n = 0; n < 3; n++) await page.getByRole('button', { name: /^Record outcome for/ }).first().click();
  await expect(page.getByText(/no longer holds WP-1042 open/)).toBeVisible();
  for (const width of [360, 768, 1024]) { await page.setViewportSize({ width, height: 800 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), { message: `${width}px`, timeout: 3_000 }).toBeLessThanOrEqual(0); }
});
test('key figures filter the list below, and a second press clears it', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due');
  const card = page.getByRole('button', { name: /^Overdue/ }), rows = page.locator('tbody tr');
  await expect(rows.nth(3)).toBeVisible();
  await expect(card).toContainText(/\d/);
  const shown = Number((await card.innerText()).match(/\d+/)![0]);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(shown);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await expect(rows.nth(3)).toBeVisible();
});
test('the information icon explains the screen and closes with Escape', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due');
  await page.getByRole('button', { name: 'About this screen' }).click();
  await expect(page.getByText('All maintenance that is coming due, with the earliest first.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('All maintenance that is coming due, with the earliest first.')).toHaveCount(0);
});
test('a saved link opens sign-in, then continues to that link', async ({ page }) => {
  await page.goto('/due?status=overdue');
  const d = page.getByRole('dialog', { name: 'Sign in' });
  await expect(d.getByText('undefined')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).include('[role=dialog]').analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([]);
  await d.getByRole('button', { name: /^Owen Pryce/ }).click();
  await expect(page).toHaveURL(/\/due\?status=overdue$/);
  await expect(page.getByRole('heading', { name: 'Due list' })).toBeVisible();
});
