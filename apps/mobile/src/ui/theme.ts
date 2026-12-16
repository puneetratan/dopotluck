import { brand } from '@dopotluck/shared';

export const colors = brand.colors;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export const type = {
  title: { fontSize: 28, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 20, fontWeight: '700', color: colors.ink },
  body: { fontSize: 16, color: colors.ink },
  muted: { fontSize: 14, color: colors.inkMuted },
} as const;
