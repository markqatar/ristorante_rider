import { I18nManager } from 'react-native'

// Colori del sito (public/site/css/theme-teal.css, tema scuro), con il turchese più chiaro per i testi piccoli.
export const color = {
  bg: '#17191b',
  surface: '#212326',
  raised: '#2b2f32',
  line: '#2f3437',
  border: '#4a5256',
  text: '#f3f5f5',
  muted: '#a3adb1',
  accent: '#58adb7',
  accentText: '#6fc4ce',
  onAccent: '#0f1719',
  danger: '#f2918c',
  dangerBg: '#3a2426',
  noticeBg: '#1f3135',
  warning: '#f0c36a',
  warningBg: '#3a3220',
} as const

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const

/** Bersaglio minimo di un tocco. */
export const TAP = 44

export const isRtl = I18nManager.isRTL
