import { describe, expect, it } from 'vitest';

import { coverImageUrl, coverPath } from './media';

describe('coverImageUrl', () => {
  const ev = '41d8c740-6cad-4920-b114-9c7aa514fc05';

  it('builds the public storage URL for an uploaded cover', () => {
    expect(coverImageUrl('https://abc.supabase.co/', `${ev}/x1.jpg`)).toBe(
      `https://abc.supabase.co/storage/v1/object/public/event-covers/${ev}/x1.jpg`,
    );
  });

  it('keeps full https URLs (covers migrated from the old app)', () => {
    expect(coverImageUrl('https://abc.supabase.co', 'https://cdn.example.com/c.jpg')).toBe(
      'https://cdn.example.com/c.jpg',
    );
  });

  it('returns null without a cover, and encodes odd characters', () => {
    expect(coverImageUrl('https://abc.supabase.co', null)).toBeNull();
    expect(coverImageUrl('http://127.0.0.1:54321', `${ev}/a b.jpg`)).toBe(
      `http://127.0.0.1:54321/storage/v1/object/public/event-covers/${ev}/a%20b.jpg`,
    );
  });

  it('coverPath puts the file in the event’s folder', () => {
    expect(coverPath(ev, 'r4nd')).toBe(`${ev}/r4nd.jpg`);
  });
});
