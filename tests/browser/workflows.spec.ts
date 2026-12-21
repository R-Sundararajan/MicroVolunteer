import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const requestPhoto = fileURLToPath(new URL('../../client/public/media/book-donations.webp', import.meta.url));

async function verifiedProfile(page: Page, request: APIRequestContext, email: string, name: string) {
  await page.goto('/signin');
  await page.getByLabel('Campus email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send verification link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
  const message = await request.get('http://127.0.0.1:4180/?email=' + encodeURIComponent(email));
  expect(message.ok()).toBeTruthy();
  const { link } = await message.json();
  await page.goto(link);
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await page.waitForURL(/\/(profile|explore)(\?|$)/);
  if (new URL(page.url()).pathname === '/profile') {
    await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
    await page.getByLabel('Full name').fill(name);
    await page.getByLabel('Campus affiliation').selectOption('Undergraduate student');
    await page.getByRole('button', { name: 'Save profile' }).click();
  }
  await expect(page).toHaveURL(/\/explore$/);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('campus lifecycle through the production bundle with SMTP verification', async ({ browser, context, page, request, isMobile }, info) => {
  const suffix = info.project.name;
  const title = 'Sort the robotics books ' + suffix;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Small acts. Real impact.' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Three students sort/ })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('landing.png'), fullPage: true });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();

  await page.getByRole('link', { name: 'Request help' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in with your campus email' })).toBeVisible();
  await verifiedProfile(page, request, 'requester-' + suffix + '@example.test', 'Test Requester');
  await page.goto('/post');
  await noOverflow(page);
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Description').fill('Help sort donated robotics books into labeled piles at the lending desk.');
  await page.getByLabel('Category').selectOption('community');
  await page.getByLabel('Campus location').selectOption('Central Library');
  await page.getByLabel('Estimated minutes').fill('10');
  await page.locator('#request-photo').setInputFiles(requestPhoto);
  await page.getByRole('checkbox', { name: /safety and privacy/ }).check();
  await page.getByRole('button', { name: 'Post request', exact: true }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByRole('img', { name: /Request photo for/ })).toBeVisible();
  const detailUrl = page.url();
  await noOverflow(page);

  const helperContext = await browser.newContext({
    viewport: page.viewportSize() ?? undefined, isMobile, hasTouch: isMobile,
    baseURL: 'http://127.0.0.1:4174',
  });
  try {
    const helper = await helperContext.newPage();
    await verifiedProfile(helper, request, 'helper-' + suffix + '@example.test', 'Test Volunteer');
    await helper.getByRole('button', { name: '5 min', exact: true }).click();
    await expect(helper.getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
    await helper.getByRole('button', { name: '15 min', exact: true }).click();
    if (isMobile) await helper.getByRole('button', { name: 'Filters', exact: true }).click();
    await helper.getByLabel('Campus location').selectOption('Central Library');
    await helper.getByRole('searchbox', { name: 'Search requests' }).fill(suffix);
    await helper.getByRole('button', { name: 'Search', exact: true }).click();
    await helper.getByRole('link', { name: new RegExp(title) }).click();
    await expect(helper.getByText('requester-' + suffix + '@example.test')).toHaveCount(0);
    await helper.getByRole('button', { name: 'Accept request' }).click();
    await expect(helper.getByRole('link', { name: 'requester-' + suffix + '@example.test' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: 'helper-' + suffix + '@example.test' })).toBeVisible();
    await helper.getByRole('button', { name: 'Submit completion' }).click();
    await helper.locator('#completion-photo').setInputFiles(requestPhoto);
    await helper.getByRole('button', { name: 'Send to requester' }).click();
    await expect(helper.getByRole('status').filter({ hasText: 'Completion sent' })).toBeVisible();

    await page.goto('/activities');
    await page.getByRole('button', { name: 'Awaiting confirmation' }).click();
    await page.getByRole('article').filter({ hasText: title }).getByRole('link', { name: 'Review completion' }).click();
    await expect(page.getByRole('img', { name: 'Completion photo from the assigned volunteer' })).toBeVisible();
    await page.getByRole('button', { name: 'Request more work' }).click();
    await expect(page.getByRole('img', { name: 'Completion photo from the assigned volunteer' })).toHaveCount(0);
    await helper.reload();
    await helper.getByRole('button', { name: 'Submit completion' }).click();
    await helper.locator('#completion-photo').setInputFiles(requestPhoto);
    await helper.getByRole('button', { name: 'Send to requester' }).click();
    await expect(helper.getByRole('status').filter({ hasText: 'Completion sent' })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Confirm completion' }).click();
    await expect(page.getByText('The requester has confirmed completion.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'helper-' + suffix + '@example.test' })).toHaveCount(0);
    await page.goto('/impact');
    await expect(page.getByRole('heading', { name: 'Completed requests by category' })).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: 'Estimated time contributed' })).toContainText('min');
    await noOverflow(page);

    await context.clearCookies();
    await page.goto(detailUrl);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Completion photo from the assigned volunteer' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'helper-' + suffix + '@example.test' })).toHaveCount(0);
  } finally { await helperContext.close(); }
});

test('demo filters, posts photos, coordinates and confirms without contacting the campus API', async ({ page, isMobile }, info) => {
  const campusCalls: string[] = [];
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) campusCalls.push(request.url()); });
  await page.goto('/demo/explore');
  await expect(page.getByText('Interactive demo', { exact: true })).toBeVisible();
  if (isMobile) await expect(page.getByRole('navigation', { name: 'Quick navigation' })).toBeVisible();
  await noOverflow(page);
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await expect(page.getByRole('link', { name: /Quick clean-up/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sort books for the donation shelf/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('demo-explore.png'), fullPage: true });
  const title = 'Sort textbooks for the campus book swap';
  await page.goto('/demo/post');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Description').fill('Sort one box of first-year textbooks by subject near the library entrance. Labels are ready.');
  await page.getByLabel('Category').selectOption('community');
  await page.getByLabel('Campus location').selectOption('Central Library');
  await page.getByLabel('Estimated minutes').fill('15');
  await page.locator('#request-photo').setInputFiles(requestPhoto);
  await expect(page.getByRole('img', { name: 'Selected photo preview' })).toBeVisible();
  await page.getByRole('checkbox', { name: /safety and privacy/ }).check();
  await page.getByRole('button', { name: 'Post request', exact: true }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await noOverflow(page);
  await page.reload();
  await expect(page.getByRole('img', { name: /Request photo for/ })).toHaveAttribute('src', /^data:image\/webp/);
  await expect(page.getByRole('button', { name: 'Accept request' })).toHaveCount(0);
  await page.getByLabel('View as').selectOption('arun');
  await expect(page.getByText('maya@example.test', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Accept request' }).click();
  await expect(page.getByText('maya@example.test', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Submit completion' }).click();
  await page.locator('#completion-photo').setInputFiles(requestPhoto);
  await page.getByRole('button', { name: 'Send to requester' }).click();
  await expect(page.getByText('The work has been submitted for confirmation.')).toBeVisible();
  await page.getByLabel('View as').selectOption('maya');
  await expect(page.getByRole('img', { name: 'Completion photo from the assigned volunteer' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm completion' }).click();
  await expect(page.getByText('The requester has confirmed completion.')).toBeVisible();
  await expect(page.getByText('arun@example.test', { exact: true })).toHaveCount(0);
  await page.goto('/demo/activities');
  await page.getByRole('button', { name: 'Completed', exact: true }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.goto('/demo/impact');
  await expect(page.getByRole('article').filter({ hasText: 'Fulfilled requests' })).toContainText('4');
  await page.getByRole('button', { name: 'Reset', exact: true }).last().click();
  await page.getByRole('link', { name: /Quick clean-up/ }).click();
  await expect(page.getByRole('button', { name: 'Accept request' })).toBeVisible();
  expect(campusCalls).toEqual([]);
});

test('a campus report can be reviewed and hidden by the configured moderator', async ({ browser, page, request, isMobile }, info) => {
  const title = 'Moderation test request ' + info.project.name;
  await verifiedProfile(page, request, 'reporter-' + info.project.name + '@example.test', 'Test Reporter');
  await page.goto('/post');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Description').fill('Meet by the library entrance to help with a moderation test.');
  await page.getByLabel('Category').selectOption('other');
  await page.getByLabel('Campus location').selectOption('Central Library');
  await page.getByLabel('Estimated minutes').fill('10');
  await page.getByRole('checkbox', { name: /safety and privacy/ }).check();
  await page.getByRole('button', { name: 'Post request', exact: true }).click();
  await page.getByRole('button', { name: 'Report request' }).click();
  await page.getByLabel('Reason').selectOption('Other');
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(page.getByText('Report submitted for review.')).toBeVisible();
  const detailUrl = page.url();
  const moderator = await browser.newContext({
    viewport: page.viewportSize() ?? undefined, isMobile, hasTouch: isMobile,
    baseURL: 'http://127.0.0.1:4174',
  });
  try {
    const review = await moderator.newPage();
    await verifiedProfile(review, request, 'moderator@example.test', 'Test Moderator');
    await review.goto('/profile');
    await review.getByRole('link', { name: 'Review reports' }).click();
    await review.getByRole('article').filter({ hasText: title }).getByRole('button', { name: 'Hide request' }).click();
    await expect(review.getByText('Report reviewed and request hidden.')).toBeVisible();
    await page.goto(detailUrl);
    await expect(page.getByRole('alert')).toContainText('Request not found.');
  } finally { await moderator.close(); }
});
