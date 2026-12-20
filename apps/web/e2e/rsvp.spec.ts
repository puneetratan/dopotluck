import { expect, test } from '@playwright/test';

import { admin, createEvent, guestName, type TestEvent } from './support';

let ev: TestEvent;

test.beforeEach(async () => {
  ev = await createEvent();
});

test.afterEach(async () => {
  await ev.cleanup();
});

test('a guest RSVPs through the group link, sees the address, then changes their answer', async ({
  page,
}) => {
  const name = guestName();
  await page.goto(`/e/${ev.shareToken}`);

  await expect(page.getByRole('heading', { level: 1, name: ev.title })).toBeVisible();
  await expect(page.getByText(`${ev.hostName} invited you to a potluck`)).toBeVisible();
  // Hidden until they say Going (the default address setting).
  await expect(page.getByText('The address is shared once you RSVP Going.')).toBeVisible();
  await expect(page.getByText('12 Maple Ave')).toHaveCount(0);
  await expect(page.getByText('2 slots still open')).toBeVisible();

  await page.getByRole('radio', { name: 'Going' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'More adults' }).click();
  await page.getByLabel('Dietary needs or allergies (optional)').fill('No nuts please');
  await page.getByRole('button', { name: 'Send RSVP' }).click();

  // Their own personal link, with the address now shown.
  await expect(page.getByText('You’re going! 🎉')).toBeVisible();
  await expect(page).toHaveURL(/\/e\/[0-9a-f]{32}\?sent=1$/);
  expect(page.url()).not.toContain(ev.shareToken);
  await expect(page.getByText('12 Maple Ave')).toBeVisible();

  // The host sees it.
  const { data: invite } = await admin()
    .from('invites')
    .select('id, rsvps(status, adults, dietary_note)')
    .eq('event_id', ev.eventId)
    .eq('name', name)
    .single();
  expect(invite?.rsvps).toMatchObject({ status: 'yes', adults: 2, dietary_note: 'No nuts please' });

  // Reopening the group link on this browser brings back their own RSVP.
  await page.goto(`/e/${ev.shareToken}`);
  await expect(page.getByRole('button', { name: 'Update my RSVP' })).toBeVisible();
  await page.getByRole('radio', { name: 'Can’t go' }).click();
  await page.getByRole('button', { name: 'Update my RSVP' }).click();
  await expect(page.getByText('Thanks for letting them know.')).toBeVisible();

  const { data: after } = await admin()
    .from('invites')
    .select('rsvps(status)')
    .eq('id', invite!.id)
    .single();
  expect(after?.rsvps).toMatchObject({ status: 'no' });
});

test('a name is required on the group link', async ({ page }) => {
  await page.goto(`/e/${ev.shareToken}`);
  await page.getByRole('button', { name: 'Send RSVP' }).click();
  await expect(page).toHaveURL(new RegExp(`/e/${ev.shareToken}$`));
  const { count } = await admin()
    .from('invites')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', ev.eventId)
    .neq('channel', 'link');
  expect(count).toBe(0);
});

test('a guest can leave an email, so the RSVP can reach their app', async ({ page }) => {
  await page.goto(`/e/${ev.shareToken}`);
  const name = guestName();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Your email (optional)').fill('not-an-email');
  await page.getByRole('button', { name: 'Send RSVP' }).click();
  // The browser's own check stops a malformed address before it is sent.
  await expect(page).toHaveURL(new RegExp(`/e/${ev.shareToken}$`));

  await page.getByLabel('Your email (optional)').fill('  Guest.E2E@Example.com ');
  await page.getByRole('button', { name: 'Send RSVP' }).click();
  await expect(page.getByText('You’re going! 🎉')).toBeVisible();
  await expect(
    page.getByText('Sign in to the dopotluck app with your email to see it there.'),
  ).toBeVisible();
  // "Open in the app" carries this guest's own link, so the app can claim the RSVP.
  const personal = new URL(page.url()).pathname.split('/').pop();
  await expect(
    page.getByRole('link', { name: 'Open in the app' }).filter({ visible: true }),
  ).toHaveAttribute('href', `dopotluck://e/${personal}`);
  // The personal page fills the email back in. (Next keeps the group-link page hidden in
  // the DOM after the redirect, so look at the visible form only.)
  await expect(page.getByLabel('Your email (optional)').filter({ visible: true })).toHaveValue(
    'guest.e2e@example.com',
  );

  const { data: invite } = await admin()
    .from('invites')
    .select('email, user_id')
    .eq('event_id', ev.eventId)
    .eq('name', name)
    .single();
  expect(invite).toEqual({ email: 'guest.e2e@example.com', user_id: null });
});

test('a cancelled event says so and takes no RSVPs', async ({ page }) => {
  await admin().from('events').update({ status: 'cancelled' }).eq('id', ev.eventId);
  await page.goto(`/e/${ev.shareToken}`);
  await expect(page.getByText('This event was cancelled.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send RSVP' })).toHaveCount(0);
});

test('link previews and calendar files work for the invite', async ({ page, request }) => {
  await page.goto(`/e/${ev.shareToken}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    `You’re invited: ${ev.title}`,
  );

  const image = await request.get(`/e/${ev.shareToken}/opengraph-image`);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');

  const ics = await request.get(`/e/${ev.shareToken}/calendar`);
  expect(ics.status()).toBe(200);
  expect(ics.headers()['content-type']).toContain('text/calendar');
  expect(await ics.text()).toContain(`SUMMARY:${ev.title}`);
});

test('an unknown or malformed invite link shows the not-found page', async ({ page }) => {
  // The invite streams inside <Suspense>, so the HTTP status is already 200 when the page
  // finds the token unknown; guests (and link previews) still get the not-found page.
  for (const path of [`/e/${'0'.repeat(32)}`, '/e/not-a-token']) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: 'This page could not be found.' }),
    ).toBeVisible();
  }
});
