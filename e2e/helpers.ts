import { expect, type Locator, type Page } from '@playwright/test';
export async function signIn(page: Page, name: string, url: string) {
  const people = await (await page.request.get('/api/v1/session/accounts')).json();
  await page.request.post('/api/v1/session', { data: { userId: people.find((p: any) => p.name === name).id } });
  await page.goto(url);
}
export const packId = async (page: Page, number: string) => (await (await page.request.get(`/api/v1/work-packs?q=${number}`)).json()).rows[0].id as string;
export const pdf = { name: 'record.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF') };
/** Fills fields by label. Lists are chosen by visible text, chips by a click. */
export async function fill(scope: Page | Locator, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    if (value === '(press)') { await scope.getByRole('button', { name: label, exact: true }).click(); continue; }
    const field = scope.getByLabel(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).first();
    await expect(field).toBeEnabled();
    if (await field.evaluate((e) => e.tagName === 'SELECT')) await field.selectOption({ label: await field.locator('option').filter({ hasText: value }).first().textContent() ?? value });
    else await field.fill(value);
  }
}
export const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
