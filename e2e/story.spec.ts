import { expect, test, type Page } from '@playwright/test';
import { day, fill, packId, pdf } from './helpers.ts';

/** One job from the front page to a closed pack, clicked and typed the way each person would. */
test('people can follow one job from due list to closed pack', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const btn = (name: string | RegExp, scope: Page | ReturnType<Page['locator']> = page) => scope.getByRole('button', { name, exact: typeof name === 'string' });
  const dialog = page.getByRole('dialog'), said = (t: string | RegExp) => expect(page.getByText(t).first()).toBeVisible();
  const become = async (from: string, to: string) => {
    await btn(new RegExp(from)).click(); await page.getByRole('menuitem', { name: 'Switch user' }).click();
    await btn(new RegExp(`^${to}`), dialog).click();
    await expect(page).toHaveURL(/\/dashboard$/); await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible(); await expect(btn(new RegExp(to))).toBeVisible(); await expect(dialog).toHaveCount(0);
  };

  // Sign in from the front page and land on the dashboard
  await page.goto('/');
  await btn('Sign in').first().click();
  await btn(/^Helen Marsh/, dialog).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  const wp = `/packs/${await packId(page, 'WP-1042')}`;

  // 1. Create a pack from the overdue work
  await page.getByRole('link', { name: 'Due list', exact: true }).click();
  await page.getByRole('checkbox', { name: /MP-61-501/ }).check();
  await page.getByRole('checkbox', { name: /MP-61-502/ }).check();
  await btn('Create work pack').click();
  await fill(dialog, { 'Planned start': day(1), 'Planned end': day(3) });
  await btn('Create work pack', dialog).click();
  await expect(page).toHaveURL(/\/packs\/[\w-]+$/);
  await said('Complete these details to release the pack');

  // 2. Fill the gaps: saving one card opens the next, then release
  await btn('Go').click();
  for (let i = 0; i < 2; i++) {
    if (i) await btn(/Use this/).click(); // the first due item already names its procedure
    for (const [label, value] of [['Required skill', 'Mechanical'], ['Estimated hours', '2'], ['Steps, one per line', 'Inspect the propeller\nRecord the result']] as const) if (!(await page.getByLabel(label).inputValue())) await fill(page, { [label]: value });
    await btn('No form needed').click();
    await btn('Save task card').click(); await said('Task card saved'); await page.waitForTimeout(300);
  }
  await said('Ready to release');
  await btn('Release pack').click();
  await said(/released$/);

  // 3. Publish a revision
  await page.goto('/documents');
  await btn('MM-M180-32').click();
  await btn('Add revision').click();
  await fill(dialog, { 'What changed': 'Brake wear limit raised to 4.0 units', 'Text of section 32-41-11': 'Clean and examine the attachment points. Measure brake disc wear at three points. Replace the brake pack if any value is below 4.0 units.' });
  await btn('Save and check impact', dialog).click();
  await said(/Publishing it will flag 3 open tasks/);
  await btn('Publish revision').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish revision' }).click();
  await said(/3 tasks flagged for review/);
  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: /Document changes\s*3/ })).toBeVisible();

  // 4. The planner resolves the two unsigned tasks
  await page.goto(wp);
  for (let i = 0; i < 2; i++) {
    await btn('Go').click();
    await said(/The procedure changed/);
    await fill(page, { Outcome: 'Updated to new revision', Reason: 'Steps now follow the new limit' }); await btn('Record outcome').click();
    await expect(page.getByText(/The procedure changed/)).toHaveCount(0);
  }

  // 5. The technician completes both tasks
  await become('Helen Marsh', 'Sam Whitlock');
  for (const name of [/Brake wear check/, /Main gear torque link check/]) {
    await page.goto('/progress');
    await btn(name).first().click();
    const start = btn('Start task', dialog), submit = btn('Submit for sign-off', dialog);
    await expect(start.or(submit)).toBeVisible();
    if (await start.isVisible()) await start.click();
    await expect(submit).toBeDisabled();
    const boxes = dialog.locator('ol input[type=checkbox]');
    for (let n = 0; n < (await boxes.count()); n++) if (!(await boxes.nth(n).isChecked())) { await boxes.nth(n).click(); await expect(boxes.nth(n)).toBeChecked(); await expect(boxes.nth(n)).toBeEnabled(); }
    await btn('Add note', dialog).click();
    const note = page.getByRole('dialog', { name: 'Add work note' });
    await fill(note, { 'What was done': 'Measured at three points', 'Hours worked': '1.5' }); await btn('Save note', note).click(); await expect(note).toHaveCount(0);
    await dialog.getByLabel(/^Upload (?!another)/).setInputFiles(pdf);
    await submit.click();
    await said('Waiting for a certifying engineer.');
  }

  // 6. The certifying engineer reviews the change on the signed task, then signs three tasks
  await page.goto('/dashboard');
  await become('Sam Whitlock', 'Priya Nair');
  await page.goto(wp);
  await btn('Go').click();
  await fill(page, { Outcome: 'No effect', Reason: 'The attachment check is unchanged' }); await btn('Record outcome').click();
  await said('Outcome recorded');
  for (let i = 0; i < 3; i++) {
    await btn('Go').click();
    await btn('Sign task', dialog).click();
    const sign = page.getByRole('dialog', { name: 'Sign task' });
    await btn('Sign task', sign).click();
    await expect(sign.getByText('Tick the statement to continue')).toBeVisible();
    await sign.getByRole('checkbox').check(); await sign.getByLabel(/^PIN/).fill('2468'); await btn('Sign task', sign).click();
    await dialog.getByRole('link', { name: 'Back to WP-1042' }).click();
  }
  await said(/Submit to QA/);

  // 7. A handover drafted with the assistant
  await btn('Assistant').click();
  await btn(/Draft shift handover/).click();
  await page.getByLabel('Handing over to').selectOption({ label: 'Tom Hale, late shift' });
  await btn('Accept and edit').click();
  await btn('Issue handover', dialog).click();
  await said('Waiting for Tom Hale to acknowledge.');
  await btn('Close', dialog).click();

  // 8. The planner submits, QA closes
  await become('Priya Nair', 'Helen Marsh');
  await page.goto(wp);
  await btn('Submit to QA').click();
  await said('WP-1042 is with QA');
  await become('Helen Marsh', 'Ruth Calder');
  await page.goto(wp);
  await said('Every closure check passes');
  await btn('Close pack').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Close pack' }).click();
  await said(/WP-1042 closed. 5 due items updated/);

  // 9. The viewer sees it in the audit trail, then signs out
  await become('Ruth Calder', 'George Lane');
  await page.goto('/reports?tab=audit');
  await expect(page.getByRole('row', { name: /Ruth Calder.*Closed.*WP-1042/ })).toBeVisible();
  await btn(/George Lane/).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(btn('Sign in').first()).toBeVisible();
  expect(errors).toEqual([]);
});
