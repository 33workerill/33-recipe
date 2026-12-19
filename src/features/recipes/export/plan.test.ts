import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESENTATION } from '@/features/recipes/presentation'
import {
  canFold,
  defaults,
  fileStem,
  pixelSize,
  placement,
  planExport,
  type Settings,
} from './plan'

const a4 = {
  ...DEFAULT_PRESENTATION,
  formatId: 'a4' as const,
  orientation: 'portrait' as const,
  print: undefined,
}
const plan = (count: number, settings: Partial<Settings> = {}) =>
  planExport(a4, count, 1122, {
    ...defaults(a4),
    layout: 'booklet',
    ...settings,
  })
describe('recipe print plan', () => {
  it('imposes the outer sheet first and keeps the inside pair in reading order', () => {
    const book = plan(8)
    expect(book.faces.map((face) => face.slots)).toEqual([
      [7, 0],
      [1, 6],
      [5, 2],
      [3, 4],
    ])
    expect(book.flip).toBe('short')
    expect(book.paper).toEqual({ widthMm: 297, heightMm: 210 })
    const left = placement(book, 0),
      right = placement(book, 1)
    expect(left.width).toBeLessThanOrEqual(148.5)
    expect(left.x + left.width).toBeLessThanOrEqual(148.5)
    expect(right.x).toBeGreaterThanOrEqual(148.5)
    expect(right.height).toBeCloseTo(210)
  })
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 35])(
    'pads %i pages to whole signatures without losing or repeating content',
    (count) => {
      const { faces } = plan(count)
      const slots = faces.flatMap((face) => face.slots)
      expect(slots.length).toBe(Math.ceil(count / 4) * 4)
      expect(slots.filter((n) => n !== null).sort((a, b) => a - b)).toEqual(
        Array.from({ length: count }, (_, i) => i),
      )
      expect(faces.map((face) => face.back)).toEqual(
        faces.map((_, i) => !!(i % 2)),
      )
    },
  )
  it('supports separate manual passes and reversed sheet order', () => {
    expect(plan(5, { pass: 'front' }).faces.map((face) => face.slots)).toEqual([
      [null, 0],
      [null, 2],
    ])
    expect(
      plan(5, { pass: 'back-reverse' }).faces.map((face) => face.slots),
    ).toEqual([
      [3, 4],
      [1, null],
    ])
    expect(plan(5, { pass: 'back' }).flip).toBeNull()
    expect(
      plan(3, { layout: 'duplex' }).faces.map((face) => face.slots),
    ).toEqual([[0], [1], [2], [null]])
    expect(plan(3, { layout: 'duplex' }).flip).toBe('long')
  })
  it('uses a landscape short-edge duplex default and exact A5 placement', () => {
    const style = {
      ...a4,
      formatId: 'a5-duplex' as const,
      orientation: 'landscape' as const,
    }
    expect(defaults(style)).toMatchObject({ layout: 'duplex', edge: 'short' })
    expect(canFold(style)).toBe(false)
    const book = planExport({ ...style, orientation: 'portrait' }, 4, 0, {
      ...defaults(style),
      layout: 'booklet',
    })
    expect(placement(book, 1)).toMatchObject({
      scale: 1,
      width: 148,
      height: 210,
      x: 148.75,
    })
  })
  it('uses actual adaptive height and excludes unprintable folding modes', () => {
    const longNote = {
      ...DEFAULT_PRESENTATION,
      formatId: 'long-note' as const,
      orientation: 'portrait' as const,
      print: undefined,
    }
    const note = planExport(longNote, 1, 1920, defaults(longNote))
    expect(note.paper.heightMm).toBe(508)
    expect(() =>
      planExport(longNote, 1, 1920, {
        ...defaults(longNote),
        layout: 'booklet',
      }),
    ).toThrow()
    expect(pixelSize(plan(1, { layout: 'pages' }).paper, 300)).toEqual({
      width: 2480,
      height: 3508,
    })
  })
  it('selects a single page and produces safe file names', () => {
    expect(plan(7, { layout: 'pages', page: 4 }).faces[0].slots).toEqual([4])
    expect(() => plan(2, { layout: 'pages', page: 2 })).toThrow()
    expect(fileStem('Пирог / тест: *', defaults(a4))).toBe(
      '33-Пирог тест-pages-all',
    )
  })
})
