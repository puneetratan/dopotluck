import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { admin } from './support';

test('the footer links to the privacy policy, terms and contact page', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');

  await footer.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await expect(page.getByText('We never upload your address book.')).toBeVisible();

  await footer.getByRole('link', { name: 'Terms' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Terms and conditions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '5. Food, allergies and events' })).toBeVisible();

  await footer.getByRole('link', { name: 'Contact us' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible();
});

test.describe('contact form', () => {
  const name = `E2E ${randomUUID().slice(0, 8)}`;

  // The form allows 5 messages an hour per sender address: give each test its own.
  test.beforeEach(async ({ page }) => {
    const b = () => Math.floor(Math.random() * 250) + 1;
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${b()}.${b()}.${b()}` });
  });

  // Only this run's messages: the desktop and phone runs work in parallel.
  test.afterAll(async () => {
    await admin().from('contact_messages').delete().like('name', `${name}%`);
  });

  test('explains a problem, keeps what was typed, then sends and saves the message', async ({
    page,
  }, info) => {
    const who = `${name} ${info.project.name}`;
    await page.goto('/contact');
    await page.getByLabel('Your name').fill(who);
    await page.getByLabel('Your email').fill('e2e@example.com');
    await page.getByLabel('What is it about?').selectOption('feedback');
    const message = page.getByLabel('Message');
    // Skip the browser's own length check to reach the server's.
    await message.evaluate((el) => el.removeAttribute('minlength'));
    await message.fill('short');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'Please write a little more, so we can help.',
    );
    await expect(page.getByLabel('Your name')).toHaveValue(who);

    await page.getByLabel('Message').fill('Loving the app. Could invites have a dark theme?');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('status')).toContainText('Thanks, your message is on its way.');

    const { data } = await admin()
      .from('contact_messages')
      .select('email, topic, message, sender_key')
      .eq('name', who)
      .single();
    expect(data).toMatchObject({
      email: 'e2e@example.com',
      topic: 'feedback',
      message: 'Loving the app. Could invites have a dark theme?',
    });
  });

  test('a bot filling the hidden field is ignored', async ({ page }, info) => {
    const who = `${name} bot ${info.project.name}`;
    await page.goto('/contact');
    await page.getByLabel('Your name').fill(who);
    await page.getByLabel('Your email').fill('bot@example.com');
    await page.getByLabel('Message').fill('Buy cheap followers now at my website');
    await page.locator('input[name=website]').fill('https://spam.example');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('status')).toBeVisible();

    const { count } = await admin()
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .eq('name', who);
    expect(count).toBe(0);
  });
});
