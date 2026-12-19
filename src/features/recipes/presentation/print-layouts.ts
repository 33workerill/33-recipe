import type { RecipeFormatId, RecipePresentation } from './types'

export const PRINT_PRESETS = {
  cut: '33 CUT',
  duplex: '33 DUPLEX',
  classic: '33 CLASSIC',
  compact: '33 COMPACT',
} as const

export const PRINT_DENSITIES = [
  'comfortable',
  'balanced',
  'compact',
  'ultra',
] as const
export type PrintPreset = keyof typeof PRINT_PRESETS
export type PrintDensity = (typeof PRINT_DENSITIES)[number]

export type PrintSettings = {
  preset: PrintPreset
  autoFit: boolean
  density: PrintDensity
  photoScale: number
  marginMm: number
  backMarginMm: number
  cutLine: boolean
}

export function printFormat(
  preset: PrintPreset,
  size: 'a4' | 'a5' = 'a4',
): RecipeFormatId {
  switch (preset) {
    case 'cut':
      return 'a4-cut'
    case 'duplex':
      return size === 'a5' ? 'a5-duplex' : 'a4-duplex'
    case 'classic':
      return 'a4'
    case 'compact':
      return 'a5'
  }
}

export function applyPrintPreset(
  presentation: RecipePresentation,
  preset: PrintPreset,
  size?: 'a4' | 'a5',
): RecipePresentation {
  const marginMm =
    preset === 'classic' ? 12 : preset === 'duplex' && size !== 'a5' ? 10 : 7
  return {
    ...presentation,
    formatId: printFormat(preset, size),
    orientation: preset === 'cut' ? 'landscape' : 'portrait',
    typographyScale: 1,
    print: {
      preset,
      autoFit: true,
      density: preset === 'compact' ? 'compact' : 'comfortable',
      photoScale: 100,
      marginMm,
      backMarginMm: marginMm,
      cutLine: true,
    },
  }
}

export function isPrintSettings(
  value: unknown,
  format: RecipeFormatId,
  orientation: RecipePresentation['orientation'],
): value is PrintSettings {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<PrintSettings>
  const inRange = (candidate: unknown, min: number, max: number) =>
    typeof candidate === 'number' &&
    Number.isFinite(candidate) &&
    candidate >= min &&
    candidate <= max
  return (
    !!item.preset &&
    Object.hasOwn(PRINT_PRESETS, item.preset) &&
    format === printFormat(item.preset, format === 'a5-duplex' ? 'a5' : 'a4') &&
    orientation === (item.preset === 'cut' ? 'landscape' : 'portrait') &&
    typeof item.autoFit === 'boolean' &&
    PRINT_DENSITIES.includes(item.density as PrintDensity) &&
    inRange(item.photoScale, 60, 140) &&
    inRange(item.marginMm, 5, 18) &&
    inRange(item.backMarginMm, 5, 18) &&
    typeof item.cutLine === 'boolean'
  )
}
