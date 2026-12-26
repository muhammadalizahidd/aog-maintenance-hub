import { expect, test } from '@playwright/test';
import { day, fill, packId, signIn } from './helpers.ts';

const FORMS: [who: string, url: string, open: string, save: string, done: RegExp, values: Record<string, string>][] = [
  ['Helen Marsh', '/aircraft', 'Add aircraft', 'Add aircraft', /G-DM77 added/, { Registration: 'G-DM77', 'Aircraft type': 'Merrow T70', 'Serial number': 'T70-077', 'Flight hours': '1200', 'Flight cycles': '900' }],
  ['Helen Marsh', '/people', 'Add person', 'Add person', /Nina Holt added/, { Name: 'Nina Holt', Role: 'Technician', Shift: 'Early', Mechanical: '(press)' }],
  ['Helen Marsh', '/due', 'Add due item', 'Add due item', /Due item added/, { Aircraft: 'G-DM01', 'Task reference': 'MP-32-900', Title: 'Gear pin check', Source: 'Maintenance programme', Skill: 'Mechanical', 'ATA chapter': '32', 'Estimated hours': '1', 'Every … days': '90', 'Last done on': day(-20) }],
  ['Helen Marsh', '/packs', 'Create work pack', 'Create work pack', /WP-\d+ created/, { Aircraft: 'G-DM01', Title: 'Cabin inspection', 'Planned start': day(2), 'Planned end': day(4) }],
  ['Helen Marsh', '/documents', 'Add document', 'Add document', /MM-M180-52 added/, { 'Document number': 'MM-M180-52', Type: 'Maintenance manual', Title: 'Merrow 180 doors', 'What changed': 'First issue', 'Section number': '52-10-01', 'Section heading': 'Door seal check', 'Text of section 52-10-01': 'Examine the seal for damage and wear.' }],
  ['Helen Marsh', '/review?tab=defects', 'Raise defect', 'Raise defect', /DF-\d+ raised/, { Title: 'Loose panel screw', Aircraft: 'G-DM01', Severity: 'Minor', 'ATA chapter': '53', Description: 'One screw is loose on the lower panel.' }],
  ['Sam Whitlock', '/review?tab=handovers', 'Write handover', 'Save draft', /Draft saved/, { 'Handing over to': 'Tom Hale', 'Completed work': 'Brake wear check', 'Open work': 'Torque link check' }],
  ['Ruth Calder', 'WP-1040', 'Return with findings', 'Return pack', /returned/, { Task: '1.', 'What needs to be corrected': 'The measurement is not recorded.' }],
];
for (const [who, url, open, save, done, values] of FORMS) test(`"${open}" explains what is missing, then saves`, async ({ page }) => {
  await signIn(page, who, '/');
  await page.goto(url.startsWith('WP') ? `/packs/${await packId(page, url)}` : url);
  await page.getByRole('button', { name: open, exact: true }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: save, exact: true }).click();
  await expect(d.getByRole('alert').first()).toBeVisible();
  await fill(d, values);
  await d.getByRole('button', { name: save, exact: true }).click();
  await expect(page.getByText(done).first()).toBeVisible();
  await expect(d).toHaveCount(0);
});
test('edit and delete work from a table, and survive a refresh', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/due?q=MP-61-401');
  await page.getByRole('button', { name: 'Actions for MP-61-401' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await page.getByRole('button', { name: 'MP-61-401-COPY', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Edited title');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.reload();
  await expect(page.getByRole('cell', { name: /^Edited title/ })).toBeVisible();
  await page.getByRole('button', { name: 'Actions for MP-61-401-COPY' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete due item' }).click();
  await expect(page.getByRole('cell', { name: /^Edited title/ })).toHaveCount(0);
});
test('a template, a blank task, a CSV import and a deferral all work', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/packs');
  await page.getByRole('button', { name: 'Task templates' }).click();
  await page.getByRole('button', { name: 'Add template' }).click();
  const t = page.getByRole('dialog', { name: 'Add template' });
  await fill(t, { Title: 'Door seal check', Skill: 'Mechanical', 'Estimated hours': '1', Steps: 'Examine the seal' }); await t.getByRole('button', { name: 'Add template' }).click();
  await expect(page.getByText('Template saved')).toBeVisible();
  await page.goto(`/packs/${await packId(page, 'WP-1043')}`);
  await page.getByRole('button', { name: 'Blank' }).click();
  await fill(page, { Title: 'Antenna bonding check', 'Required skill': 'Avionics', 'Estimated hours': '1', 'Steps, one per line': 'Measure the bonding' });
  await page.getByRole('button', { name: 'No form needed' }).click(); await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText('Task added')).toBeVisible();
  await page.goto('/due');
  await page.getByRole('button', { name: 'Import' }).click();
  const head = (await page.getByText(/^Columns:/).textContent())!.replace('Columns: ', '').split(', ');
  const row = (ref: string) => head.map((h) => ({ registration: 'G-DM01', ref, title: 'Imported check', source: 'programme', ata: '32', skill: 'Mechanical', estHours: '1', intervalDays: '60', lastDate: day(-10) })[h] ?? '').join(',');
  await page.getByLabel('Choose CSV file').setInputFiles({ name: 'due.csv', mimeType: 'text/csv', buffer: Buffer.from([head.join(','), row('MP-32-801'), row('MP-32-802')].join('\n')) });
  await page.getByRole('button', { name: 'Import items' }).click();
  await expect(page.getByText('2 items imported')).toBeVisible();
  await signIn(page, 'Priya Nair', '/review?tab=defects');
  await page.getByRole('button', { name: 'DF-206' }).click();
  await page.getByRole('button', { name: 'Defer', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Defer DF-206' });
  await fill(d, { 'Why can this wait': 'Play is within limits', 'Limit date': day(20), 'Deferral reference': 'DEF-22' }); await d.getByRole('button', { name: 'Defer defect' }).click();
  await page.getByRole('button', { name: 'See due item' }).click();
  await expect(page.getByRole('cell', { name: /^Rectify: Play in upper rudder hinge/ })).toBeVisible();
});
