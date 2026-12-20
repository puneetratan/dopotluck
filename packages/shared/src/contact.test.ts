import { describe, expect, it } from 'vitest';

import { contactInput } from './contact';

const ok = {
  name: ' Asha ',
  email: 'asha@example.com',
  topic: 'help',
  message: 'How do I add a co-host?',
};

describe('contactInput', () => {
  it('accepts a normal message and trims it', () => {
    const res = contactInput.safeParse(ok);
    expect(res.success).toBe(true);
    expect(res.data?.name).toBe('Asha');
  });

  it('explains each problem in plain words', () => {
    const msg = (over: object) =>
      contactInput.safeParse({ ...ok, ...over }).error?.issues[0]?.message;
    expect(msg({ name: '  ' })).toBe('Please tell us your name.');
    expect(msg({ email: 'asha@' })).toBe('Please check your email address.');
    expect(msg({ topic: 'sales' })).toBe('Please pick a topic.');
    expect(msg({ message: 'hi' })).toBe('Please write a little more, so we can help.');
    expect(msg({ message: 'x'.repeat(4001) })).toMatch(/under 4000/);
  });
});
