/** "Sat, Dec 19 · 6:30 PM", shown in the event's own time zone. */
export function formatEventWhen(
  startsAt: string | Date,
  timeZone: string,
  locale = 'en-US',
): string {
  const d = typeof startsAt === 'string' ? new Date(startsAt) : startsAt;
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(d);
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(d);
  return `${day} · ${time}`;
}

/** "13 slots · Appetizers 3 · Mains 3 · …" */
export function menuSummary(menu: { name: string; slots: number }[]): string {
  const total = menu.reduce((n, c) => n + c.slots, 0);
  if (total === 0) return 'No dish slots';
  const parts = menu.filter((c) => c.slots > 0).map((c) => `${c.name} ${c.slots}`);
  return [`${total} ${total === 1 ? 'slot' : 'slots'}`, ...parts].join(' · ');
}

/**
 * Suggested start for a new event: the next Saturday (at least 5 days away)
 * at the template's default time, in the device's local time.
 */
export function suggestStart(now: Date, defaultTime: string | null | undefined): Date {
  const [h = 18, m = 0] = (defaultTime ?? '18:00').split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  const daysToSat = (6 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + daysToSat);
  if (d.getTime() - now.getTime() < 5 * 24 * 3600 * 1000) d.setDate(d.getDate() + 7);
  return d;
}
