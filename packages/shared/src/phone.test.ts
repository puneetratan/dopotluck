import { describe, expect, it } from 'vitest';

import { callingCode, toE164 } from './phone';
import { phoneE164 } from './schemas';

describe('toE164', () => {
  it('accepts local formats using the device region', () => {
    expect(toE164('(415) 212-7777', 'US')).toBe('+14152127777');
    expect(toE164('415 212 7777', 'us')).toBe('+14152127777');
    expect(toE164('98765 43210', 'IN')).toBe('+919876543210');
    expect(toE164('020 7946 0018', 'GB')).toBe('+442079460018');
  });
  it('keeps an explicit country code whatever the region', () => {
    expect(toE164('+91 98765 43210', 'US')).toBe('+919876543210');
    expect(toE164('+14152127777', undefined)).toBe('+14152127777');
  });
  it('rejects invalid numbers', () => {
    expect(toE164('12345', 'US')).toBeNull();
    expect(toE164('hello', 'US')).toBeNull();
    expect(toE164('4152127777', undefined)).toBeNull(); // no region, no +
  });
  it('always produces something the E.164 schema accepts', () => {
    expect(phoneE164.safeParse(toE164('415 212 7777', 'US')).success).toBe(true);
  });
});

describe('callingCode', () => {
  it('maps regions to dialing codes', () => {
    expect(callingCode('US')).toBe('+1');
    expect(callingCode('IN')).toBe('+91');
    expect(callingCode('XX')).toBeNull();
  });
});
