import type { EventType } from './enums';
import type { PartyOptionsRow } from './events';

/** themes.tokens in the database. */
export type ThemeTokens = { bg: string; accent: string; ink: string; motif: string };
export type Theme = { id: string; name: string; tokens: ThemeTokens; is_premium: boolean };

export type Template = {
  id: string;
  name: string;
  event_type: EventType;
  theme_id: string | null;
  menu: { name: string; slots: number }[];
  party_options: PartyOptionsRow;
  default_time: string | null; // 'HH:MM:SS'
  description: string | null;
};

/**
 * Line icons (24×24, stroke) for each theme motif, drawn on the invite cover.
 * Unknown motifs fall back to the pot.
 */
export const themeMotifs: Record<string, string> = {
  pot: 'M4 12h16M6 12v2a6 6 0 0 0 12 0v-2M9 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4',
  diya: 'M4 14h16c0 4-4 6-8 6s-8-2-8-6zM12 4c2 2 2 4 0 6-2-2-2-4 0-6z',
  star: 'M12 3l2.5 6H21l-5 4 2 7-6-4-6 4 2-7-5-4h6.5z',
  leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l8-8',
  cake: 'M4 20h16v-8H4zM4 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0M12 12V8M12 4v1',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  cup: 'M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2',
  sparkle: 'M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3',
  moon: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
};

export const motifPath = (motif: string | undefined) =>
  themeMotifs[motif ?? 'pot'] ?? themeMotifs.pot!;

/** Used when an event has no theme (blank start). */
export const defaultThemeTokens: ThemeTokens = {
  bg: '#5A3E9A',
  accent: '#FCE1CC',
  ink: '#FFFFFF',
  motif: 'pot',
};
