import { expect, test, type Page } from '@playwright/test';

const shot = (page: Page, name: string, project: string) =>
  page.screenshot({ path: `test-results/screenshots/${project}-${name}.png`, fullPage: false });

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'page should not scroll sideways').toBeLessThanOrEqual(1);
}

test('home page shows news by sub-sector, a policy highlight and the knowledge areas', async ({ page }, info) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/last updated/i).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /policy/i }).first()).toBeVisible();
  await expect(page.locator('a[href*="/news/sector/"]').first()).toBeVisible();
  for (const area of ['design', 'construction', 'digital']) {
    await expect(page.locator(`a[href$="/knowledge/${area}/"]`).first()).toBeVisible();
  }
  await noHorizontalScroll(page);
  await shot(page, 'home', info.project.name);
});

test('news filters combine, are stored in the URL and survive a reload', async ({ page }, info) => {
  await page.goto('news/');
  await expect(page.locator('[data-news-filter][data-ready="true"]')).toBeAttached();
  await page.selectOption('#f-sector', 'rail');
  await expect(page).toHaveURL(/sector=rail/);
  const status = page.locator('[data-status]');
  await expect(status).toHaveText(/\d+ items? found/);
  const firstCount = Number((await status.textContent())!.match(/\d+/)![0]);
  expect(firstCount).toBeGreaterThan(0);
  // Every visible card carries the Rail chip.
  const cards = page.locator('[data-results] article');
  const n = await cards.count();
  for (let i = 0; i < n; i++) await expect(cards.nth(i).getByRole('link', { name: 'Rail', exact: true })).toBeVisible();

  await page.selectOption('#f-type', 'policy');
  await expect(page).toHaveURL(/sector=rail/);
  await expect(page).toHaveURL(/type=policy/);
  const secondCount = Number((await status.textContent())!.match(/\d+/)![0]);
  expect(secondCount).toBeLessThanOrEqual(firstCount);

  await page.reload();
  await expect(page.locator('[data-news-filter][data-ready="true"]')).toBeAttached();
  await expect(page.locator('#f-sector')).toHaveValue('rail');
  await expect(page.locator('#f-type')).toHaveValue('policy');
  await noHorizontalScroll(page);
  await shot(page, 'news-filtered', info.project.name);

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page).not.toHaveURL(/sector=/);
  await expect(page.locator('#f-sector')).toHaveValue('');
});

test('news filters can be operated with the keyboard alone', async ({ page }) => {
  await page.goto('news/');
  await expect(page.locator('[data-news-filter][data-ready="true"]')).toBeAttached();
  await page.locator('#f-q').focus();
  await page.keyboard.type('bridge');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/q=bridge/);
  await page.locator('#f-sector').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page).toHaveURL(/sector=/);
});

test('sector pages, latest policy and archive exist', async ({ page }) => {
  await page.goto('news/sector/highways/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Highways/);
  await page.goto('news/policy/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/policy/i);
  await page.goto('news/archive/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/archive/i);
});

test('search finds a knowledge article', async ({ page }, info) => {
  await page.goto('search/');
  const box = page.getByRole('searchbox').or(page.getByPlaceholder(/search/i)).first();
  await box.fill('clothoid');
  const hit = page.locator('.pagefind-ui__result-link').first();
  await expect(hit).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.pagefind-ui__result-link', { hasText: /infrastructure/i }).first()).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, 'search', info.project.name);
});

test('skip link, navigation and theme toggle work from the keyboard', async ({ page }) => {
  await page.goto('knowledge/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /skip to/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);

  const toggle = page.locator('#theme-toggle');
  const before = await toggle.getAttribute('aria-pressed');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).not.toHaveAttribute('aria-pressed', before!);
  await expect(page.locator('html')).toHaveAttribute('data-theme', before === 'true' ? 'light' : 'dark');
});

test('a knowledge article shows its draft status, references and glossary links', async ({ page }, info) => {
  await page.goto('knowledge/digital/ifc-for-infrastructure/');
  await expect(page.getByText('Draft: awaiting engineer review')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Practical example' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Common mistakes' })).toBeVisible();
  const term = page.getByRole('link', { name: 'Clothoid', exact: true });
  await term.click();
  await expect(page).toHaveURL(/glossary\/#clothoid$/);
  await expect(page.locator('#clothoid')).toBeVisible();
  await page.goBack();
  await noHorizontalScroll(page);
  await shot(page, 'article', info.project.name);
});

test('wide article tables scroll inside a focusable region, not the page', async ({ page }, info) => {
  await page.goto('knowledge/digital/cobie/');
  const region = page.getByRole('region', { name: /^Table: Name, CreatedBy, Manufacturer/ });
  await expect(region).toBeVisible();
  await region.focus();
  await expect(region).toBeFocused();
  await noHorizontalScroll(page);
  await shot(page, 'cobie', info.project.name);
});

test('no knowledge article scrolls sideways', async ({ page }) => {
  await page.goto('knowledge/');
  const hrefs = await page.locator('main a[href*="/knowledge/"]').evaluateAll((as) =>
    [...new Set(as.map((a) => (a as HTMLAnchorElement).href).filter((h) => /\/knowledge\/[a-z]+\/[a-z0-9-]+\/$/.test(h)))],
  );
  expect(hrefs.length).toBeGreaterThanOrEqual(25);
  for (const href of hrefs) {
    await page.goto(href);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, href).toBeLessThanOrEqual(1);
  }
});

test('glossary lists terms A–Z with links to articles', async ({ page }, info) => {
  await page.goto('glossary/');
  await expect(page.getByRole('heading', { level: 1, name: /glossary/i })).toBeVisible();
  await expect(page.locator('#letter-A')).toBeVisible();
  await expect(page.locator('#limit-state-design, #ultimate-limit-state').first()).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, 'glossary', info.project.name);
});
