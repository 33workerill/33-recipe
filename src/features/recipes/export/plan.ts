import {
  getPageGeometry,
  isDuplexFormat,
  type RecipePresentation,
} from '@/features/recipes/presentation'

export type Layout = 'pages' | 'duplex' | 'booklet'
export type Output = 'pdf' | 'png' | 'jpeg' | 'print'
export type Pass = 'all' | 'front' | 'back' | 'back-reverse'
export type Edge = 'long' | 'short'
export type Settings = {
  layout: Layout
  pass: Pass
  edge: Edge
  output: Output
  dpi: number
  quality: number
  page: number | null
}
export type Size = { widthMm: number; heightMm: number }
export type Face = { sheet: number; back: boolean; slots: (number | null)[] }
export type Plan = {
  paper: Size
  source: Size
  faces: Face[]
  flip: Edge | null
}

export function defaults(style: RecipePresentation): Settings {
  const { widthMm, heightMm } = getPageGeometry(
    style.formatId,
    style.orientation,
  )
  return {
    layout: isDuplexFormat(style.formatId) ? 'duplex' : 'pages',
    pass: 'all',
    edge: widthMm > heightMm ? 'short' : 'long',
    output: 'pdf',
    dpi: 300,
    quality: 0.94,
    page: null,
  }
}

export function canFold(style: RecipePresentation) {
  return (
    style.formatId === 'book-spread' ||
    (style.orientation === 'portrait' &&
      ['a4', 'a5', 'a4-duplex', 'a5-duplex'].includes(style.formatId))
  )
}

// Each slot is a zero-based source page. Null is an intentional blank, never
// a repeated cover. Outer sheets come first, viewed from the printed side.
export function planExport(
  style: RecipePresentation,
  count: number,
  firstHeight: number,
  settings: Settings,
): Plan {
  if (!Number.isInteger(count) || count < 1)
    throw new Error('Нет страниц для экспорта.')
  const { layout, pass, page } = settings
  if (style.formatId === 'a4-cut' && layout !== 'pages')
    throw new Error(
      '33 CUT печатается как альбомный лист A4 с двумя карточками.',
    )
  const geometry = getPageGeometry(style.formatId, style.orientation)
  const source = {
    widthMm: geometry.widthMm,
    heightMm: geometry.adaptive ? (firstHeight * 25.4) / 96 : geometry.heightMm,
  }
  if (geometry.adaptive && layout !== 'pages')
    throw new Error('Для двусторонней печати выберите фиксированный формат.')
  const booklet = layout === 'booklet'
  if (booklet && !canFold(style))
    throw new Error('Для брошюры выберите книжный A4 или A5.')
  const paper = booklet ? { widthMm: 297, heightMm: 210 } : source
  const flip =
    layout === 'pages' || pass !== 'all'
      ? null
      : booklet
        ? 'short'
        : settings.edge
  const faces: Face[] = []
  if (layout === 'pages') {
    if (page !== null && (!Number.isInteger(page) || page < 0 || page >= count))
      throw new Error('Страница недоступна.')
    for (let i = 0; i < count; i++)
      if (page === null || page === i)
        faces.push({ sheet: i, back: false, slots: [i] })
  } else {
    const sheets = Math.ceil(count / (booklet ? 4 : 2))
    const slot = (i: number) => (i < count ? i : null)
    for (let i = 0; i < sheets; i++) {
      const low = i * 2
      const high = sheets * 4 - 1 - low
      if (pass === 'all' || pass === 'front')
        faces.push({
          sheet: i,
          back: false,
          slots: booklet ? [slot(high), low] : [low],
        })
      if (pass !== 'front')
        faces.push({
          sheet: i,
          back: true,
          slots: booklet ? [slot(low + 1), slot(high - 1)] : [slot(low + 1)],
        })
    }
    if (pass === 'back-reverse') faces.reverse()
  }
  return { source, paper, faces, flip }
}

export function placement(plan: Plan, slot: number) {
  const { source, paper } = plan
  const span = paper.widthMm / plan.faces[0].slots.length
  const scale = Math.min(
    span / source.widthMm,
    paper.heightMm / source.heightMm,
  )
  const width = source.widthMm * scale
  const height = source.heightMm * scale
  return {
    scale,
    width,
    height,
    x: slot * span + (span - width) / 2,
    y: (paper.heightMm - height) / 2,
  }
}

export function pixelSize(size: Size, dpi: number) {
  return {
    width: Math.round((size.widthMm * dpi) / 25.4),
    height: Math.round((size.heightMm * dpi) / 25.4),
  }
}

export function fileStem(title: string, settings: Settings) {
  const name = Array.from(
    title
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, 90)
    .join('')
    .replace(/[. ]+$/, '')
  const suffix = settings.layout === 'booklet' ? 'A4-A5' : settings.layout
  return [
    '33',
    name || 'Рецепт',
    suffix,
    settings.layout === 'pages' && settings.page !== null
      ? String(settings.page + 1)
      : settings.pass,
  ].join('-')
}
