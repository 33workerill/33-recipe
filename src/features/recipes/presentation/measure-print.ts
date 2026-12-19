import {
  paginateRecipeElement,
  pageGeometryViolations,
  type MeasuredPage,
} from './pagination'
import {
  PRINT_DENSITIES,
  type PrintDensity,
  type PrintSettings,
} from './print-layouts'

/** Lay out each stream in the same renderer before assigning it to a physical sheet. */
export function measurePrint(
  source: HTMLElement,
  host: HTMLElement,
  settings: PrintSettings,
  fits?: (page: HTMLElement) => boolean,
) {
  const paired = settings.preset === 'cut' || settings.preset === 'duplex'
  const cut = settings.preset === 'cut'
  const candidates = settings.autoFit
    ? PRINT_DENSITIES.slice(PRINT_DENSITIES.indexOf(settings.density))
    : [settings.density]
  const title = source.dataset.recipeTitle?.trim()
  const shortTitle =
    title && Array.from(title).length > 52
      ? Array.from(title).slice(0, 51).join('') + '…'
      : title
  const makeSource = (density: PrintDensity, part?: 'front' | 'back') => {
    const node = source.cloneNode(true) as HTMLElement
    node.dataset.density = density
    if (!part) return node
    node.dataset.printPart = part
    node.dataset.side = part
    node.classList.remove('recipe-side-front', 'recipe-side-back')
    for (const unit of node.querySelectorAll<HTMLElement>(
      '[data-layout-unit]',
    )) {
      const front =
        ['intro', 'ingredients'].includes(unit.dataset.layoutUnit ?? '') ||
        unit.classList.contains('recipe-nutrition')
      if (front !== (part === 'front')) unit.remove()
    }
    return node
  }

  const measure = (density: PrintDensity, singlePageOnly: boolean) => {
    const options = { duplex: false, singlePageOnly, fits }
    if (!paired) {
      return paginateRecipeElement(makeSource(density), host, options).map(
        (page) => ({ ...page, density }),
      )
    }
    const frontSource = makeSource(density, 'front')
    const backSource = makeSource(density, 'back')
    const front = paginateRecipeElement(frontSource, host, options)
    if (!front.length) return []
    const back = paginateRecipeElement(backSource, host, {
      ...options,
      runningTitle: shortTitle || 'Приготовление',
    })
    if (!back.length) return []

    const sheets = Math.max(front.length, back.length)
    const output: MeasuredPage[] = []
    for (let sheet = 0; sheet < sheets; sheet++) {
      const left = front[sheet]
      const right = back[sheet]
      if (!cut) {
        for (const [side, page] of [
          ['front', left],
          ['back', right],
        ] as const) {
          output.push({
            html: page?.html ?? '',
            anchors: page?.anchors,
            heightPx: page?.heightPx ?? left?.heightPx ?? right.heightPx,
            density,
            side,
            sheet,
          })
        }
        continue
      }

      const paper = source.cloneNode(false) as HTMLElement
      paper.dataset.density = density
      const content = document.createElement('div')
      content.className = 'recipe-page-content'
      content.dataset.recipePageContent = ''
      for (const [page, template] of [
        [left, frontSource],
        [right, backSource],
      ] as const) {
        const card = template.cloneNode(false) as HTMLElement
        card.dataset.printCard = ''
        card.removeAttribute('aria-label')
        const inner = content.cloneNode(false) as HTMLElement
        inner.innerHTML = page?.html ?? ''
        card.append(inner)
        content.append(card)
      }
      paper.append(content)
      host.replaceChildren(paper)
      if (pageGeometryViolations(paper).length)
        throw new Error(
          'Содержимое карточек выходит за печатную область 33 CUT.',
        )
      output.push({
        html: content.innerHTML,
        anchors: [...(left?.anchors ?? []), ...(right?.anchors ?? [])],
        heightPx: paper.getBoundingClientRect().height,
        density,
        side: 'single',
        sheet,
      })
    }
    host.replaceChildren()
    return output
  }

  for (const density of candidates) {
    const pages = measure(density, true)
    if (pages.length) return pages
  }
  const comfortable = measure(settings.density, false)
  const densest = candidates.at(-1)!
  if (densest === settings.density) return comfortable
  // Use smaller text only when it fits the complete recipe on fewer sheets.
  const compact = measure(densest, false)
  return compact.length < comfortable.length ? compact : comfortable
}
