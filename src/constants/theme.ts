export const colors = {
  // Calm obsidian clinical palette — zero neon glare
  bg: '#0B0E11',
  bgElevated: '#12161C',
  surface: '#171C24',
  surfaceHover: '#1D242E',
  surfaceBorder: '#232B36',
  surfaceBorderStrong: '#303B4A',

  text: '#F3F4F6',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',

  // Single primary accent (calm clinical teal-emerald)
  teal: '#14B8A6',
  tealLight: '#2DD4BF',
  tealDark: '#0D9488',
  tealBg: 'rgba(20, 184, 166, 0.10)',
  tealBorder: 'rgba(20, 184, 166, 0.28)',

  // Signal red — strictly for emergencies & refusal actions
  red: '#DC2626',
  redLight: '#F87171',
  redDark: '#B91C1C',
  redBg: 'rgba(220, 38, 38, 0.11)',
  redBorder: 'rgba(220, 38, 38, 0.30)',

  // Muted amber — awaiting / caution / monsoon
  amber: '#D97706',
  amberLight: '#FBBF24',
  amberBg: 'rgba(217, 119, 6, 0.11)',
  amberBorder: 'rgba(217, 119, 6, 0.30)',

  // Clean info blue — ambulance live route
  blue: '#38BDF8',
  blueBg: 'rgba(56, 189, 248, 0.10)',
  blueBorder: 'rgba(56, 189, 248, 0.28)',

  // Confirmation green
  emerald: '#10B981',
  emeraldBg: 'rgba(16, 185, 129, 0.10)',
  emeraldBorder: 'rgba(16, 185, 129, 0.28)',

  purple: '#9CA3AF',
  purpleBg: 'rgba(156, 163, 175, 0.10)',
};

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const READINESS_COLORS = {
  high: '#10B981',
  medium: '#D97706',
  low: '#DC2626',
  unverified: '#6B7280',
};

export function getReadinessColor(score: number, feedStatus?: 'live' | 'simulated' | 'none'): string {
  if (feedStatus === 'none') return READINESS_COLORS.unverified;
  if (score >= 70) return READINESS_COLORS.high;
  if (score >= 45) return READINESS_COLORS.medium;
  return READINESS_COLORS.low;
}
