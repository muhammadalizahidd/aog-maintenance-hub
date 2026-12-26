import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { day, fill, packId, signIn } from './helpers.ts';

const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const top = (page: Page) => page.getByRole('banner'), tabs = (page: Page) => page.getByRole('navigation', { name: 'Shortcuts' });
const said = (page: Page, text: string | RegExp) => expect(page.locator('[data-toasts]').getByText(text).first()).toBeVisible();

const SCREENS: [string, string][] = [['Sam Whitlock', '/dashboard'], ['Helen Marsh', '/due'], ['Helen Marsh', '/packs'], ['Helen Marsh', 'WP-1043'], ['Ruth Calder', 'WP-1040'], ['Helen Marsh', '/progress'], ['Sam Whitlock', '/progress?person=me'], ['Helen Marsh', '/progress?view=team'], ['Helen Marsh', '/documents'], ['Ruth Calder', '/review?tab=qa'], ['Sam Whitlock', '/review?tab=defects'], ['Sam Whitlock', '/review?tab=handovers'], ['George Lane', '/reports'], ['George Lane', '/reports?tab=audit'], ['Helen Marsh', '/aircraft'], ['Helen Marsh', '/people']];
for (const [who, url] of SCREENS) test(`phone: ${url} for ${who} fits, scrolls as one page and has touch-sized controls`, async ({ page }) => {
  await signIn(page, who, '/');
  await page.goto(url.startsWith('WP') ? `/packs/${await packId(page, url)}` : url);
  await expect(top(page).getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('table')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([]);
  for (const [width, height] of [[390, 664], [320, 568], [430, 932], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    const look = () => page.evaluate(() => {
      const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      const size = (e: Element) => (e.matches('input[type=checkbox],input[type=radio]') ? e.closest('label') ?? e : e).getBoundingClientRect();
      const inText = (e: Element) => !!e.closest('p, [class*="sr-only"]') || e.classList.contains('link');
      return {
        sideways: document.documentElement.scrollWidth - innerWidth > 0,
        boxes: [...document.querySelectorAll('main *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 8 && e.clientHeight > 60).length,
        small: [...document.querySelectorAll('a, button, input, select')].filter((e) => shown(e) && !inText(e) && size(e).height < 43.5).map((e) => `${e.getAttribute('aria-label') ?? e.textContent}: ${Math.round(size(e).height)}`),
        zooms: [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea')].filter((e) => shown(e) && parseFloat(getComputedStyle(e).fontSize) < 16).length,
      };
    });
    await expect.poll(look, { message: `${width} by ${height}`, timeout: 4_000 }).toEqual({ sideways: false, boxes: 0, small: [], zooms: 0 });
  }
});

test('phone: the menu, the bottom bar and search reach every screen', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/dashboard');
  await btn(page, 'Open menu').tap();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu.getByRole('link')).toHaveCount(9);
  await menu.getByRole('link', { name: 'Documents' }).tap();
  await expect(page).toHaveURL(/\/documents$/); await expect(menu).toHaveCount(0);
  await tabs(page).getByRole('link', { name: 'Packs' }).tap();
  await expect(top(page).getByRole('heading', { name: 'Work packs' })).toBeVisible();
  await btn(page, 'Search everything').tap();
  await page.getByRole('searchbox', { name: 'Search everything' }).fill('WP-1042');
  await page.getByRole('dialog').getByRole('button', { name: /WP-1042/ }).first().tap();
  await expect(top(page).getByRole('heading', { name: 'WP-1042' })).toBeVisible();
  await btn(page, 'Open menu').tap(); await btn(page, 'Assistant').tap();
  await expect(page.getByRole('complementary', { name: 'Assistant' })).toBeVisible(); await btn(page, 'Close assistant').tap();
  await signIn(page, 'Sam Whitlock', '/dashboard');
  await tabs(page).getByRole('link', { name: 'My tasks' }).tap();
  await expect(top(page).getByRole('heading', { name: 'My tasks' })).toBeVisible();
  await expect(tabs(page).getByRole('link', { name: 'My tasks' })).toHaveAttribute('aria-current', 'page');
});
test('phone: filters, order, and Back returns to the same place in the list', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/documents');
  const names = page.getByRole('region', { name: 'Documents' }).locator('li > button');
  await expect(names.nth(5)).toBeVisible(); const all = await names.count();
  await btn(page, 'Filters').tap();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await sheet.getByLabel('Authority').selectOption({ index: 2 });
  await sheet.getByLabel('Order by').selectOption({ label: 'Title' });
  await sheet.getByRole('button', { name: 'Show results' }).tap();
  await expect(sheet).toHaveCount(0); await expect.poll(() => names.count()).toBeLessThan(all);
  await btn(page, 'Clear filters').tap(); await expect(names).toHaveCount(all);
  // Dragging the sheet down puts it away.
  await btn(page, /^Filters/).tap(); await expect(sheet).toBeVisible(); await page.waitForTimeout(350);
  const at = (await sheet.boundingBox())!; await page.mouse.move(at.x + 150, at.y + 20); await page.mouse.down(); await page.mouse.move(at.x + 150, at.y + 170, { steps: 5 }); await page.mouse.up();
  await expect(sheet).toHaveCount(0);
  await page.evaluate(() => scrollTo({ top: 420, behavior: 'instant' })); await page.waitForTimeout(100);
  await names.nth(5).tap(); await expect(page).toHaveURL(/\/documents\/[\w-]+$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack(); await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
});

test('phone: one job by touch, from due item to closed pack, with a camera photo', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'Helen Marsh', '/due');
  const plane = (await (await page.request.get('/api/v1/aircraft')).json()).rows.find((a: any) => a.registration === 'G-DM05'), doc = (await (await page.request.get('/api/v1/documents?q=MM-T70-61')).json()).rows[0];
  const made = await page.request.post('/api/v1/due-items', { data: { aircraftId: plane.id, ref: 'PH-61-001', title: 'Phone propeller check', source: 'programme', skill: 'Mechanical', documentId: doc.id, section: doc.sections[0].number, ata: '61', estHours: 1, intervalDays: 30, lastDate: day(-10), intervalFh: '', lastFh: '', intervalFc: '', lastFc: '' } });
  expect(made.ok(), await made.text()).toBe(true);
  await page.goto('/due?q=PH-61-001');

  // Plan
  await page.getByRole('checkbox', { name: /PH-61-001/ }).tap();
  await btn(page, 'Create work pack').tap();
  const form = page.getByRole('dialog', { name: 'Create work pack' });
  await fill(form, { 'Planned start': day(0), 'Planned end': day(2) }); await form.getByRole('button', { name: 'Create work pack' }).tap();
  await expect(page).toHaveURL(/\/packs\/[\w-]+$/); const pack = page.url(), id = pack.split('/').pop()!;
  await btn(page, 'Go').tap();
  const task = page.getByRole('dialog', { name: 'Task 1 of 1' });
  await task.getByLabel('Steps, one per line').fill('Look at the blades\nRecord the result');
  await task.getByRole('group', { name: 'Required forms' }).getByRole('button').first().tap();
  await task.getByRole('button', { name: 'Save task card' }).tap(); await said(page, 'Task card saved'); await expect(task).toHaveCount(0);
  await btn(page, 'Release pack').tap(); await said(page, /released$/);
  await btn(page, /Phone propeller check/).tap();
  await task.getByRole('button', { name: 'Assign', exact: true }).last().tap();
  const assign = page.getByRole('dialog', { name: 'Assign task' }); await assign.getByRole('radio', { name: /Sam Whitlock/ }).check(); await assign.getByRole('button', { name: 'Save assignment' }).tap(); await said(page, 'Assigned to Sam Whitlock');
  await page.goBack(); await expect(task).toHaveCount(0); await expect(page).toHaveURL(pack);

  // Carry out
  await signIn(page, 'Sam Whitlock', '/dashboard');
  await tabs(page).getByRole('link', { name: 'My tasks' }).tap();
  await btn(page, /^Not started/).tap(); await btn(page, /Phone propeller check/).tap();
  const mine = page.getByRole('dialog', { name: 'Task', exact: true });
  await mine.getByRole('button', { name: 'Start task' }).tap();
  for (const step of ['Look at the blades', 'Record the result']) { const box = mine.getByRole('checkbox', { name: step }); await expect(box).toBeEnabled(); await box.tap(); await expect(box).toBeChecked(); }
  await mine.getByRole('button', { name: 'Add note' }).tap();
  const note = page.getByRole('dialog', { name: 'Add work note' }); await fill(note, { 'What was done': 'Checked by torch', 'Hours worked': '1' }); await note.getByRole('button', { name: 'Save note' }).tap(); await expect(note).toHaveCount(0);
  // A 12-megapixel photo, larger than the upload limit until the app resizes it.
  const photo = Buffer.from(await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const g = c.getContext('2d')!, d = g.createImageData(3000, 1000); for (let y = 0; y < 4; y++) { for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.random() * 255; d.data[i + 1] = Math.random() * 255; d.data[i + 2] = 90; d.data[i + 3] = 255; } g.putImageData(d, 0, y * 1000); } const b = await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), 'image/jpeg', 0.9)); return new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]!); r.readAsDataURL(b); }); }), 'base64');
  expect(photo.length).toBeGreaterThan(6e6);
  await mine.getByLabel(/^Photograph/).setInputFiles({ name: 'IMG_0001.jpeg', mimeType: 'image/jpeg', buffer: photo }); await said(page, /attached/);
  const detail = await (await page.request.get(`/api/v1/work-packs/${id}`)).json(), file = (await (await page.request.get(`/api/v1/tasks/${detail.tasks[0].id}`)).json()).attachments[0];
  expect(file.name).toBe('IMG_0001.jpg'); expect((await (await page.request.get(`/api/v1/attachments/${file.id}/file`)).body()).length).toBeLessThan(photo.length / 2);
  await mine.getByRole('button', { name: 'Submit for sign-off' }).tap(); await expect(mine.getByText('Waiting for a certifying engineer.')).toBeVisible();

  // Sign, submit and close
  await signIn(page, 'Priya Nair', pack);
  await btn(page, 'Go').tap(); const open = page.getByRole('dialog', { name: /^Task/ }).first(); await open.getByRole('button', { name: 'Sign task' }).tap();
  const sign = page.getByRole('dialog', { name: 'Sign task' }); await sign.getByRole('checkbox').tap(); await expect(sign.getByLabel(/^PIN/)).toHaveAttribute('inputmode', 'numeric'); await sign.getByLabel(/^PIN/).fill('2468'); await sign.getByRole('button', { name: 'Sign task' }).tap(); await said(page, 'Task signed');
  await signIn(page, 'Helen Marsh', pack); await btn(page, 'Submit to QA').tap(); await said(page, /is with QA/);
  await signIn(page, 'Ruth Calder', pack); await btn(page, 'Close pack').tap(); await page.getByRole('alertdialog').getByRole('button', { name: 'Close pack' }).tap(); await said(page, /closed. 1 due item updated/);
  expect(errors).toEqual([]);
});
