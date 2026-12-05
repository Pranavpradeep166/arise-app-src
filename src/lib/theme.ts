import { Platform } from 'react-native';

export const colors = {
  bg: '#05060B',
  bgRaised: '#0A0D18',
  surface: '#0E1324',
  surfaceHi: '#141B33',
  border: '#1C2747',
  borderHi: '#2D4A8A',
  primary: '#4DA3FF',
  primaryDim: '#1E4F8F',
  violet: '#8B5CF6',
  gold: '#F5C451',
  success: '#3DDC97',
  danger: '#FF4D6D',
  text: '#E8EEFF',
  textDim: '#A7B3D1',
  muted: '#7D8BB0', // 4.9:1 on surface (was 3.9:1)
  hairline: 'rgba(160,180,230,0.10)',
  slab: '#0B0F1D', // grouped-list surface
} as const;

export const fonts = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }),
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 16 } as const;

/** Glow shadow used by "System" panels. */
export const glow = (color: string = colors.primary, strength = 0.55) => ({
  shadowColor: color,
  shadowOpacity: strength,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 0 },
});

/** Type scale for the refined screens: SF Pro on iOS, tabular figures for anything that counts. */
export const type = {
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  body: { fontSize: 16, fontWeight: '600', letterSpacing: -0.1 },
  sub: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  section: { fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  num: { fontVariant: ['tabular-nums'] },
} as const;
