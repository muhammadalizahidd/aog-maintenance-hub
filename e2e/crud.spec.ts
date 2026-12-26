import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { day, fill, packId, pdf, signIn } from './helpers.ts';

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const menu = async (page: Page, trigger: string, item: string) => { await press(page, trigger); await page.getByRole('menuitem', { name: item, exact: true }).click(); };
const said = (page: Page, text: string | RegExp) => expect(page.locator('[data-toasts]').getByText(text).first()).toBeVisible();
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
const confirm = (page: Page, action: string) => page.getByRole('alertdialog').getByRole('button', { name: action }).click();
const rowOf = (page: Page, text: string) => page.locator('tbody tr').filter({ hasText: text });
/** Records a step does not test are made through the API, as the person signed in. */
const make = async (page: Page, url: string, data: object) => { const r = await page.request.post(`/api/v1${url}`, { data }); expect(r.ok(), await r.text()).toBe(true); return r.json(); };
const first = async (page: Page, url: string) => (await (await page.request.get(`/api/v1${url}`)).json()).rows[0];

test('aircraft: add, edit, refresh, delete; one in use is protected', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/aircraft');
  await press(page, 'Add aircraft');
  await fill(dialog(page, 'Add aircraft'), { Registration: 'G-CR01', 'Aircraft type': 'Merrow 180', 'Serial number': 'S-1', 'Flight hours': '10', 'Flight cycles': '5' });
  await dialog(page, 'Add aircraft').getByRole('button', { name: 'Add aircraft' }).click(); await said(page, 'G-CR01 added');
  await rowOf(page, 'G-CR01').getByRole('button', { name: 'G-CR01', exact: true }).click();
  await fill(dialog(page, 'Edit G-CR01'), { 'Serial number': 'S-1-EDITED' }); await press(page, 'Save changes'); await said(page, 'Aircraft saved');
  await page.reload(); await expect(rowOf(page, 'S-1-EDITED')).toHaveCount(1);
  await menu(page, 'Actions for G-CR01', 'Delete'); await confirm(page, 'Delete aircraft'); await expect(rowOf(page, 'G-CR01')).toHaveCount(0);
  await menu(page, 'Actions for G-DM01', 'Delete'); await confirm(page, 'Delete aircraft'); await said(page, /Other records use this/);
  await page.reload(); await expect(rowOf(page, 'G-DM01')).toHaveCount(1);
});
test('people: add, edit, deactivate, delete; one in use is protected', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/people');
  await press(page, 'Add person');
  await fill(dialog(page, 'Add person'), { Name: 'Casey Crud', Role: 'Technician', Shift: 'Late', Cabin: '(press)' });
  await dialog(page, 'Add person').getByRole('button', { name: 'Add person' }).click(); await said(page, 'Casey Crud added');
  await menu(page, 'Actions for Casey Crud', 'Edit');
  await fill(dialog(page, 'Edit Casey Crud'), { 'Available hours': '12' }); await page.getByLabel('Active account').uncheck(); await press(page, 'Save changes'); await said(page, 'Person saved');
  await page.reload(); await expect(rowOf(page, 'Casey Crud')).toContainText('12');
  const accounts = await (await page.request.get('/api/v1/session/accounts')).json(); expect(accounts.some((a: any) => a.name === 'Casey Crud')).toBe(false);
  await menu(page, 'Actions for Casey Crud', 'Delete'); await confirm(page, 'Delete person'); await expect(rowOf(page, 'Casey Crud')).toHaveCount(0);
  await menu(page, 'Actions for Sam Whitlock', 'Delete'); await confirm(page, 'Delete person'); await said(page, /Other records use this/);
});
test('task templates: add, edit, delete', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/packs'); await press(page, 'Task templates');
  await press(page, 'Add template');
  await fill(dialog(page, 'Add template'), { Title: 'Crud template', Skill: 'Cabin', 'Estimated hours': '2', Steps: 'Look at it' }); await dialog(page, 'Add template').getByRole('button', { name: 'Add template' }).click(); await said(page, 'Template saved');
  await menu(page, 'Actions for Crud template', 'Edit');
  await fill(dialog(page, 'Edit template'), { Title: 'Crud template edited', Steps: 'Look at it\nRecord it' }); await press(page, 'Save changes');
  await page.reload(); await press(page, 'Task templates');
  await expect(page.getByRole('listitem').filter({ hasText: 'Crud template edited' })).toContainText('2 steps');
  await menu(page, 'Actions for Crud template edited', 'Delete'); await confirm(page, 'Delete template'); await said(page, 'Template deleted');
  await expect(page.getByText('Crud template edited')).toHaveCount(0);
});
test('work pack and its tasks: build, edit, reorder, copy, print, delete', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/packs');
  const due = await first(page, '/due-items?planned=no&aircraftId=' + (await first(page, '/aircraft?q=G-DM02')).id);
  const pack = await make(page, '/work-packs', { title: 'Crud pack', aircraftId: due.aircraftId, station: 'Eastmoor', plannedStart: day(3), plannedEnd: day(4) });
  await page.goto(`/packs/${pack.id}`);
  await menu(page, 'More actions', 'Edit pack details'); await fill(dialog(page, /^Edit WP/), { Title: 'Crud pack edited', 'Planning notes': 'Bring a torch' }); await press(page, 'Save changes'); await said(page, 'Work pack saved');
  await expect(page.getByText('Bring a torch')).toBeVisible();
  const list = page.getByRole('region', { name: 'Tasks', exact: true }).getByRole('listitem');
  await press(page, 'From due list'); await page.getByRole('checkbox', { name: new RegExp(due.ref) }).check(); await press(page, 'Add tasks'); await said(page, '1 task added'); await expect(list).toHaveCount(1);
  await press(page, 'From template'); await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).first().click(); await said(page, /Task added/); await expect(list).toHaveCount(2);
  await press(page, 'Blank'); await fill(page, { Title: 'Blank crud task', 'Required skill': 'Cabin', 'Estimated hours': '1', 'Steps, one per line': 'Look' }); await press(page, 'No form needed'); await press(page, 'Add task'); await said(page, /^Task added$/); await expect(list).toHaveCount(3);
  await list.filter({ hasText: 'Blank crud task' }).getByRole('button').first().click();
  await press(page, 'Move up'); await expect(list.nth(1)).toContainText('Blank crud task'); await press(page, 'Move down'); await expect(list.nth(2)).toContainText('Blank crud task');
  await page.getByLabel('Title').fill('Blank task edited'); await press(page, 'Save task card'); await said(page, 'Task card saved');
  await page.reload(); await expect(list.nth(2)).toContainText('Blank task edited');
  await list.nth(2).getByRole('button').first().click(); await menu(page, 'More task actions', 'Duplicate task'); await expect(list).toHaveCount(4);
  await list.filter({ hasText: 'Blank task edited (copy)' }).getByRole('button').first().click(); await menu(page, 'More task actions', 'Delete task'); await confirm(page, 'Delete task'); await said(page, 'Task deleted'); await expect(list).toHaveCount(3);
  await menu(page, 'More actions', 'Duplicate pack'); await said(page, 'Pack duplicated'); await expect(page.getByText('Crud pack edited (copy)')).toBeVisible(); await expect(list).toHaveCount(3);
  await menu(page, 'More actions', 'Delete draft'); await confirm(page, 'Delete draft'); await expect(page).toHaveURL(/\/packs$/);
  await page.goto(`/packs/${pack.id}/print`); await expect(page.getByRole('heading', { level: 1 })).toContainText('Crud pack edited'); await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3);
  await page.goto(`/packs/${pack.id}`); await menu(page, 'More actions', 'Delete draft'); await confirm(page, 'Delete draft'); await said(page, /deleted/);
  await page.goto(`/packs/${pack.id}`); await expect(page.getByText('This could not be loaded')).toBeVisible();
});
test('due list: add a selection to a draft pack, and export', async ({ page }) => {
  await signIn(page, 'Owen Pryce', '/due');
  const plane = await first(page, '/aircraft?q=G-DM03'), due = await first(page, `/due-items?planned=no&aircraftId=${plane.id}`), pack = await make(page, '/work-packs', { title: 'Waiting for work', aircraftId: plane.id, station: 'Eastmoor', plannedStart: day(3), plannedEnd: day(4) });
  await page.goto(`/due?q=${due.ref}&aircraftId=${plane.id}`);
  const saved = page.waitForEvent('download'); await press(page, 'Export');
  const text = readFileSync(await (await saved).path(), 'utf8'); expect(text.split('\r\n')[0]).toContain('"ref","aircraft","title"'); expect(text).toContain(due.ref);
  await page.getByRole('checkbox', { name: new RegExp(`^Select ${due.ref}`) }).check(); await press(page, 'Add to draft pack');
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(pack.number) }).click();
  await expect(page).toHaveURL(new RegExp(pack.id)); await expect(page.getByRole('region', { name: 'Tasks', exact: true })).toContainText(due.title);
});
test('due list: a long list shows 100 rows, then more', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/'); const run = `LONG${Date.now()}`;
  await make(page, '/due-items/import', { commit: true, rows: Array.from({ length: 130 }, (_, i) => ({ ref: `${run}-${i}`, title: 'Long list item', registration: 'G-DM05', source: 'programme', ata: '25', skill: 'Cabin', estHours: '1', intervalDays: '300', lastDate: day(-5) })) });
  await page.goto(`/due?q=${run}`); await expect(page.getByText('Showing 100 of 130')).toBeVisible();
  await press(page, 'Show 30 more'); await expect(page.locator('tbody tr')).toHaveCount(130); await expect(page.getByText(/^Showing/)).toHaveCount(0);
});
test('documents: add with a file, edit, change the file, revise, archive, restore, delete', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/documents'); await press(page, 'Add document');
  const add = dialog(page, 'Add document');
  await fill(add, { 'Document number': 'PL-CRUD', Type: 'Planning note', Title: 'Crud note', 'What changed': 'First issue', 'Section number': '1', 'Section heading': 'Only section', 'Text of section 1': 'Read this.' });
  await add.getByLabel('Document file').setInputFiles(pdf); await add.getByRole('button', { name: 'Add document' }).click(); await said(page, 'PL-CRUD added');
  const saved = page.waitForEvent('download'); await page.getByRole('link', { name: 'record.pdf' }).click(); expect((await saved).suggestedFilename()).toBe('record.pdf');
  await press(page, 'Remove record.pdf'); await confirm(page, 'Remove file'); await said(page, 'File removed');
  await page.getByLabel('Add file to revision 1').setInputFiles({ ...pdf, name: 'second.pdf' }); await expect(page.getByRole('link', { name: 'second.pdf' })).toBeVisible();
  await menu(page, 'More actions', 'Edit document'); await fill(dialog(page, 'Edit PL-CRUD'), { Title: 'Crud note edited' }); await press(page, 'Save changes'); await said(page, 'Document saved');
  await page.reload(); await expect(page.getByText('Crud note edited')).toBeVisible();
  const revise = async (summary: string) => { await press(page, 'Add revision'); const d = dialog(page, /^Add revision/); await fill(d, { 'What changed': summary, 'Text of section 1': 'Read this twice.' }); await d.getByRole('button', { name: 'Save and check impact' }).click(); await expect(page.getByRole('heading', { name: /Revision 2 is a draft/ })).toBeVisible(); };
  await revise('Second issue');
  await press(page, 'Edit draft'); await fill(dialog(page, /^Edit draft/), { 'What changed': 'Second issue, edited' }); await press(page, 'Save draft'); await expect(page.getByText('Second issue, edited')).toBeVisible();
  await press(page, 'Delete draft'); await confirm(page, 'Delete draft'); await said(page, 'Draft deleted'); await expect(page.getByRole('heading', { name: /is a draft/ })).toHaveCount(0);
  await revise('Second issue again'); await press(page, 'Publish revision'); await confirm(page, 'Publish revision'); await said(page, /Revision 2 published/);
  await page.getByRole('link', { name: 'Compare revisions' }).click(); await expect(page.getByText('Second issue again')).toBeVisible();
  await menu(page, 'More actions', 'Archive'); await said(page, 'Document archived');
  await page.goto('/documents?archived=yes'); await rowOf(page, 'PL-CRUD').getByRole('button').first().click();
  await menu(page, 'More actions', 'Restore'); await said(page, 'Document restored');
  await menu(page, 'More actions', 'Delete'); await confirm(page, 'Delete document'); await expect(page).toHaveURL(/\/documents$/); await expect(rowOf(page, 'PL-CRUD')).toHaveCount(0);
  await rowOf(page, 'MM-M180-32').getByRole('button').first().click(); await menu(page, 'More actions', 'Delete'); await confirm(page, 'Delete document'); await said(page, /Archive it instead/);
});
test('defects: raise with a photo, edit, remove the photo, delete', async ({ page }) => {
  await signIn(page, 'Sam Whitlock', '/review?tab=defects'); await press(page, 'Raise defect');
  const d = dialog(page, 'Raise defect');
  await fill(d, { Title: 'Crud defect', Aircraft: 'G-DM01', Severity: 'Minor', 'ATA chapter': '53', Description: 'A scratch.' }); await d.getByLabel('Photo or document').setInputFiles(pdf);
  await d.getByRole('button', { name: 'Raise defect' }).click(); await said(page, /raised/); await press(page, 'Open defect');
  const panel = dialog(page, /Crud defect/); await expect(panel.getByRole('link', { name: 'record.pdf' })).toBeVisible();
  await panel.getByRole('button', { name: 'Edit' }).click(); await fill(dialog(page, /^Edit DF/), { Title: 'Crud defect edited' }); await press(page, 'Save changes'); await said(page, 'Defect saved');
  await page.reload(); await expect(dialog(page, /Crud defect edited/)).toBeVisible();
  await press(page, 'Remove record.pdf'); await confirm(page, 'Remove file'); await expect(page.getByRole('link', { name: 'record.pdf' })).toHaveCount(0);
  await press(page, 'Delete'); await confirm(page, 'Delete defect'); await said(page, /deleted/); await expect(rowOf(page, 'Crud defect edited')).toHaveCount(0);
});
test('defects: a refused file does not raise the defect twice', async ({ page }) => {
  await signIn(page, 'Sam Whitlock', '/review?tab=defects'); await press(page, 'Raise defect');
  const d = dialog(page, 'Raise defect');
  await fill(d, { Title: 'Only once', Aircraft: 'G-DM01', Severity: 'Minor', 'ATA chapter': '53', Description: 'x' }); await d.getByLabel('Photo or document').setInputFiles({ name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await d.getByRole('button', { name: 'Raise defect' }).click(); await said(page, /fake.pdf was not attached/); await expect(d).toHaveCount(0); await expect(rowOf(page, 'Only once')).toHaveCount(1);
});
test('defects: one person fixes, another verifies', async ({ page }) => {
  await signIn(page, 'Sam Whitlock', '/'); const plane = await first(page, '/aircraft?q=G-DM01'), d = await make(page, '/defects', { title: 'Needs two people', aircraftId: plane.id, ata: '53', severity: 'minor', description: 'x' }), url = `/review?tab=defects&defect=${d.id}`;
  await signIn(page, 'Priya Nair', url); await press(page, 'Rectify'); await fill(dialog(page, /^Rectify/), { 'What was done': 'Replaced it' }); await press(page, 'Record rectification');
  await expect(page.getByText('Someone other than you must verify this.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Verify', exact: true })).toHaveCount(0);
  await signIn(page, 'Daniel Frost', url); await press(page, 'Verify'); await said(page, /verified/); await expect(page.getByText('Verified by Daniel Frost')).toBeVisible(); await expect(page.getByRole('dialog').getByRole('button', { name: 'Edit' })).toHaveCount(0);
});
test('handovers: write, edit, delete, issue, acknowledge', async ({ page }) => {
  await signIn(page, 'Sam Whitlock', '/review?tab=handovers');
  const write = async (work: string) => { await press(page, 'Write handover'); await fill(dialog(page, 'Write shift handover'), { 'Handing over to': 'Tom Hale', 'Completed work': work, 'Open work': work }); await press(page, 'Save draft'); await press(page, 'Open draft'); };
  await write('Crud first'); await press(page, 'Edit'); await fill(dialog(page, 'Edit shift handover'), { 'Open work': 'Crud first edited' }); await press(page, 'Save draft');
  await page.reload(); await expect(page.getByRole('dialog').getByText('Crud first edited')).toBeVisible();
  await press(page, 'Delete'); await confirm(page, 'Delete draft'); await said(page, 'Draft deleted'); await expect(rowOf(page, 'Crud first edited')).toHaveCount(0);
  await write('Crud second'); await press(page, 'Issue handover'); await said(page, 'Issued to Tom Hale'); await expect(page.getByRole('dialog').getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await signIn(page, 'Tom Hale', page.url()); await press(page, 'Acknowledge'); await said(page, 'Handover acknowledged'); await expect(page.getByRole('dialog').getByText(/^Acknowledged \d/)).toBeVisible();
});
test('work on a released task: assign, unassign, notes, files, block, not required, cancel', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/');
  const due = (await (await page.request.get('/api/v1/due-items?planned=no')).json()).rows.find((d: any) => d.documentId && d.skill === 'Mechanical' && d.registration === 'G-DM04');
  const pack = await make(page, '/work-packs', { title: 'Released crud', aircraftId: due.aircraftId, station: 'Calder Bay', plannedStart: day(1), plannedEnd: day(4) });
  const k = await make(page, `/work-packs/${pack.id}/tasks`, { title: 'Crud live task', ata: due.ata, zone: '', skill: 'Mechanical', estHours: 1, steps: ['Look.'], requiredForms: ['Inspection record'], signoffType: 'single', references: [{ documentId: due.documentId, section: due.section }] });
  const url = `/packs/${pack.id}?task=${k.id}`;
  await page.goto(`/packs/${pack.id}`); await press(page, /^Release/); await said(page, /released/);
  await page.goto(url); await page.getByRole('button', { name: 'Assign', exact: true }).first().click();
  const a = dialog(page, 'Assign task'); await a.getByRole('button', { name: 'Save assignment' }).click(); await expect(a.getByRole('alert')).toContainText('Choose a person');
  await a.getByRole('radio', { name: /Sam Whitlock/ }).check(); await a.getByRole('button', { name: 'Save assignment' }).click(); await said(page, 'Assigned to Sam Whitlock');
  await press(page, 'Change'); await a.getByRole('radio', { name: /Nobody/ }).check(); await a.getByRole('button', { name: 'Save assignment' }).click(); await said(page, 'Assignment removed'); await expect(page.getByText('Nobody yet')).toBeVisible();
  await page.getByRole('button', { name: 'Assign', exact: true }).first().click(); await a.getByRole('radio', { name: /Sam Whitlock/ }).check(); await a.getByRole('button', { name: 'Save assignment' }).click(); await said(page, 'Assigned to Sam Whitlock');

  await signIn(page, 'Sam Whitlock', url); await press(page, 'Start task'); await said(page, 'Task started');
  await press(page, 'Add note'); await fill(dialog(page, 'Add work note'), { 'What was done': 'Crud note', 'Hours worked': '1' }); await press(page, 'Save note'); await said(page, 'Note saved');
  const notes = page.locator('section').filter({ hasText: 'Work notes and hours' }).last();
  await notes.getByRole('button', { name: 'Edit' }).click(); await fill(dialog(page, 'Edit note'), { 'What was done': 'Crud note edited', 'Hours worked': '2' }); await press(page, 'Save note'); await expect(notes).toContainText('Crud note edited');
  await notes.getByRole('button', { name: 'Delete' }).click(); await confirm(page, 'Delete note'); await expect(notes).toContainText('No notes yet.');
  await page.getByLabel('Upload Inspection record').setInputFiles(pdf); await said(page, 'Inspection record attached'); await press(page, 'Remove record.pdf'); await confirm(page, 'Remove file'); await said(page, 'File removed'); await expect(page.getByLabel('Upload Inspection record')).toHaveCount(1);
  const step = page.getByRole('checkbox', { name: 'Look.' }); await step.click(); await expect(step).toBeChecked(); await step.click(); await expect(step).not.toBeChecked();
  await menu(page, 'More task actions', 'Mark as blocked'); await fill(dialog(page, 'Mark as blocked'), { 'What is stopping': 'No jack' }); await dialog(page, 'Mark as blocked').getByRole('button', { name: 'Mark as blocked' }).click(); await expect(page.getByText('Blocked: No jack')).toBeVisible();
  await press(page, 'Unblock task'); await said(page, 'Task unblocked');

  await signIn(page, 'Helen Marsh', url); await menu(page, 'More task actions', 'Edit task card'); const e = dialog(page, 'Edit task card'); await fill(e, { Title: 'Crud live task edited' }); await e.getByRole('button', { name: 'Save task card' }).click(); await said(page, 'Task card saved');
  await menu(page, 'More task actions', 'Mark not required'); await fill(dialog(page, 'Mark not required'), { 'Why is this': 'Done before' }); await dialog(page, 'Mark not required').getByRole('button', { name: 'Mark not required' }).click(); await expect(page.getByText('Not required: Done before')).toBeVisible();
  await menu(page, 'More actions', 'Cancel pack'); await fill(dialog(page, /^Cancel WP/), { 'Why is this pack': 'Aircraft moved' }); await dialog(page, /^Cancel WP/).getByRole('button', { name: 'Cancel pack' }).click(); await expect(page.getByText('Cancelled: Aircraft moved')).toBeVisible();
});
test('a signed task can be reopened by a certifying engineer', async ({ page }) => {
  await signIn(page, 'Priya Nair', '/'); const id = await packId(page, 'WP-1042'), k = (await (await page.request.get(`/api/v1/work-packs/${id}`)).json()).tasks.find((x: any) => x.status === 'signed');
  await page.goto(`/packs/${id}?task=${k.id}`); await menu(page, 'More task actions', 'Reopen for rework'); await fill(dialog(page, 'Reopen for rework'), { 'Why does it': 'Torque not recorded' }); await press(page, 'Reopen task'); await said(page, 'Task reopened'); await expect(page.getByText('(superseded)').first()).toBeVisible();
});
test('a viewer sees every screen and no way to change it', async ({ page }) => {
  await signIn(page, 'George Lane', '/'); const pack = await packId(page, 'WP-1043'), live = await packId(page, 'WP-1044'), doc = await first(page, '/documents'), defect = await first(page, '/defects?status=open');
  for (const u of ['/dashboard', '/due', '/packs', `/packs/${pack}`, `/packs/${live}`, '/documents', `/documents/${doc.id}`, '/progress', '/review?tab=qa', '/review?tab=defects', `/review?tab=defects&defect=${defect.id}`, '/review?tab=handovers', '/reports', '/reports?tab=audit', '/aircraft', '/people']) {
    await page.goto(u); await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('dialog')).first()).toBeVisible(); await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: /^(Add|Create|Edit|Delete|Remove|Import|Write|Raise|Assign|Release|Publish|Archive|Cancel pack|Rectify|Verify|Defer|Actions for|Task templates|Blank|From due list|From template)\b/ }), u).toHaveCount(0);
  }
});
test('the assistant searches, checks a pack and drafts a handover', async ({ page }) => {
  await signIn(page, 'Sam Whitlock', '/'); await page.goto(`/packs/${await packId(page, 'WP-1043')}`); await press(page, 'Assistant');
  const panel = page.getByRole('complementary', { name: 'Assistant' });
  await panel.getByLabel('Find an approved procedure').fill('brake disc wear'); await press(page, 'Search procedures'); await expect(panel.getByRole('listitem').first()).toContainText('revision');
  await panel.getByRole('button', { name: /^Check completeness/ }).click(); await expect(panel.getByRole('heading', { level: 3 })).toContainText('WP-1043');
  await panel.getByRole('button', { name: /^Draft shift handover/ }).click(); await panel.getByLabel('Handing over to').selectOption({ index: 1 }); await press(page, 'Accept and edit');
  await expect(page).toHaveURL(/tab=handovers&handover=/); await press(page, 'Delete'); await confirm(page, 'Delete draft'); await said(page, 'Draft deleted');
  const doc = await first(page, '/documents'); await page.goto(`/documents/${doc.id}`); await press(page, 'Assistant'); await panel.getByRole('button', { name: /^Summarise this document/ }).click(); await expect(panel.getByRole('heading', { level: 3 })).toContainText(doc.number);
});
test('search, switch user, audit trail and sign out', async ({ page }) => {
  await signIn(page, 'Helen Marsh', '/dashboard');
  await page.getByLabel('Search everything').fill('WP-1044'); await page.locator('[data-hit]').first().click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('WP-1044');
  await page.goto('/reports?tab=audit'); await expect(page.locator('tbody tr').first()).toBeVisible();
  const saved = page.waitForEvent('download'); await press(page, 'Export page'); expect(readFileSync(await (await saved).path(), 'utf8')).toContain('"time","person"');
  await page.getByRole('button', { name: /^Helen Marsh/ }).click(); await page.getByRole('menuitem', { name: 'Switch user' }).click(); await page.getByRole('dialog').getByRole('button', { name: /Ruth Calder/ }).click(); await said(page, 'Signed in as Ruth Calder');
  await page.getByRole('button', { name: /^Ruth Calder/ }).click(); await page.getByRole('menuitem', { name: 'Sign out' }).click(); await expect(page.getByRole('button', { name: 'Open the system' }).first()).toBeVisible();
  expect((await page.request.get('/api/v1/me')).status()).toBe(401);
});
