// Midnight Executive palette + geometry, copied from services/pptx_report.py (hex without '#').
export const C = {
  primary: '3245B7',
  deep: '1E2761',
  gold: 'F9B935',
  canvas: 'F8FAFC',
  ink: '0F172A',
  muted: '64748B',
  line: 'E2E8F0',
  white: 'FFFFFF',
  ice: 'B0C2F9',
  red: 'DF202E',
  orange: 'EF8700',
  zebra: 'EEF1FB',
  light: '819AE9',
} as const
export const FONT = 'Arial'
export const MONO = 'Consolas'
export const G = {
  w: 13.333,
  h: 7.5,
  margin: 0.55,
  contentW: 13.333 - 2 * 0.55,
  band: 0.95,
  bodyTop: 1.5,
  footerTop: 7.08,
  gap: 0.3,
} as const
// Doughnut slices carry in-slice white labels (outEnd is invalid for doughnuts), so each must contrast >= 4.5 with white.
export const DOUGHNUT_PALETTE = [
  '3245B7',
  '1E2761',
  '0F766E',
  'B45309',
  '7C3AED',
  'B91C1C',
  '475569',
  '15803D',
  '9D174D',
  '0369A1',
]
