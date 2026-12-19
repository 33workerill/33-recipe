import { describe, expect, it } from 'vitest'
import { applyPrintPreset } from './print-layouts'
import { getPageGeometry } from './layout'
import { DEFAULT_PRESENTATION, isPresentation } from './types'
import { loadPresentation, savePresentation } from './storage'
import { canFold, defaults, planExport } from '@/features/recipes/export/plan'
import { measurePrint } from './measure-print'

describe('Smart Print Layouts', () => {
  it('measures densities in order and preserves the selected measurement for export', () => {
    const style = applyPrintPreset(DEFAULT_PRESENTATION, 'classic')
    const source = document.createElement('article')
    source.innerHTML =
      '<div data-recipe-page-content><p data-layout-unit="intro">Title</p></div>'
    const given: string[] = []
    const pages = measurePrint(
      source,
      document.createElement('div'),
      style.print!,
      (page) => {
        const density = page.dataset.density!
        given.push(density)
        return density === 'compact'
      },
    )
    expect([...new Set(given)]).toEqual(['comfortable', 'balanced', 'compact'])
    expect(pages).toHaveLength(1)
    expect(pages[0].density).toBe('compact')
    expect(pages[0].html).toContain('Title')
  })

  it('keeps ingredients and nutrition on the face and steps and tips on the reverse', () => {
    const style = applyPrintPreset(DEFAULT_PRESENTATION, 'duplex')
    const source = document.createElement('article')
    source.dataset.recipeTitle = 'Test'
    source.innerHTML = `<div data-recipe-page-content>
      <div class="recipe-intro" data-layout-container><h1 data-layout-unit="intro">Test</h1></div>
      <p data-layout-unit="ingredients">Flour</p>
      <p data-layout-unit="method">Mix the batter</p>
      <p data-layout-unit="extras" class="recipe-nutrition">500 kcal</p>
      <p data-layout-unit="extras">Chill before serving</p>
    </div>`
    const [front, back] = measurePrint(
      source,
      document.createElement('div'),
      style.print!,
      () => true,
    )
    expect(front.side).toBe('front')
    expect(back.side).toBe('back')
    expect(front.html).toContain('Flour')
    expect(front.html).toContain('500 kcal')
    expect(front.html).not.toContain('Mix the batter')
    expect(back.html).toContain('Mix the batter')
    expect(back.html).toContain('Chill before serving')
    expect(back.html).not.toContain('Flour')
  })
  it('keeps saved legacy presentations and round-trips new settings', () => {
    expect(isPresentation(DEFAULT_PRESENTATION)).toBe(true)
    const cut = applyPrintPreset(DEFAULT_PRESENTATION, 'cut')
    cut.print!.backMarginMm = 14
    savePresentation('cut-test', cut)
    expect(loadPresentation('cut-test')).toEqual(cut)
    expect(isPresentation({ ...cut, orientation: 'portrait' })).toBe(false)
  })

  it('exports 33 CUT as a single landscape sheet rather than booklet slots', () => {
    const cut = applyPrintPreset(DEFAULT_PRESENTATION, 'cut')
    expect(getPageGeometry(cut.formatId, cut.orientation)).toEqual({
      widthMm: 297,
      heightMm: 210,
      adaptive: false,
    })
    const options = defaults(cut)
    expect(canFold(cut)).toBe(false)
    expect(planExport(cut, 1, 0, options)).toMatchObject({
      paper: { widthMm: 297, heightMm: 210 },
      flip: null,
      faces: [{ slots: [0], back: false }],
    })
    expect(() =>
      planExport(cut, 1, 0, { ...options, layout: 'booklet' }),
    ).toThrow()
  })

  it.each([
    ['a4', 210, 297],
    ['a5', 148, 210],
  ] as const)(
    'imposes %s 33 DUPLEX in front-back order with long edge flip',
    (size, widthMm, heightMm) => {
      const style = applyPrintPreset(DEFAULT_PRESENTATION, 'duplex', size)
      const plan = planExport(style, 4, 0, defaults(style))
      expect(plan.paper).toEqual({ widthMm, heightMm })
      expect(plan.flip).toBe('long')
      expect(plan.faces.map(({ back, slots }) => [back, slots])).toEqual([
        [false, [0]],
        [true, [1]],
        [false, [2]],
        [true, [3]],
      ])
    },
  )
})
