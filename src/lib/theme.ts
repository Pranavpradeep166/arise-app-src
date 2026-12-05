import { Platform } from 'react-native';

// ARISE "Abyss" theme: near-black with a violet cast, violet neon, gold kept for rank and rewards.
export const colors = {
  bg: '#07050D', // abyss
  bgRaised: '#0E0A18',
  surface: '#120D1F', // obsidian panel
  surfaceHi: '#1A1330',
  slab: '#100B1B',
  border: '#2A1F45',
  borderHi: '#4B3880',
  hairline: 'rgba(183,160,255,0.12)',
  primary: '#A77BFF', // violet neon, 6.3:1 on panels
  primaryDim: '#4B2F8F',
  glow: '#C9AEFF', // bright core of glows
  violet: '#B48CFF',
  gold: '#F2C86B',
  success: '#4FE0B5',
  danger: '#FF6B86',
  azure: '#7DB8FF',
  arcane: '#5EE6F0', // INT
  text: '#EFE9FF',
  textDim: '#B7ABDA', // 8.9:1
  muted: '#8E82B3', // 5.4:1 on panels
} as const;

export const fonts = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }),
  /** Engraved display serif for titles, plaques and big numbers. Loaded in the root layout. */
  display: 'Cinzel_700Bold',
  displayHeavy: 'Cinzel_900Black',
  displayRegular: 'Cinzel_500Medium',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 16 } as const;

/** Widest the app column gets on a laptop or tablet; everything centres inside it. */
export const MAX_WIDTH = 480;

/** Neon glow (iOS / web shadow). */
export const glow = (color: string = colors.primary, strength = 0.55, size = 14) => ({
  shadowColor: color,
  shadowOpacity: strength,
  shadowRadius: size,
  shadowOffset: { width: 0, height: 0 },
});

/** Type scale. Body copy stays in SF Pro for legibility; Cinzel is reserved for display moments. */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 30, letterSpacing: 0.5 },
  title: { fontFamily: fonts.display, fontSize: 21, letterSpacing: 0.4 },
  plaque: { fontFamily: fonts.display, fontSize: 12, letterSpacing: 1.6 },
  body: { fontSize: 16, fontWeight: '600', letterSpacing: -0.1 },
  sub: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  section: { fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  num: { fontVariant: ['tabular-nums'] },
} as const;
