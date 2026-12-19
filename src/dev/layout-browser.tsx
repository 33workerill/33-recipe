import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { RecipeRenderer } from '@/features/recipes/presentation/RecipeRenderer'
import { createDemoRecipe } from '@/features/recipes/data/development-recipe'
import { pizzaRecipe } from '@/features/recipes/model/__fixtures__/recipes'
import {
  DEFAULT_PRESENTATION,
  applyPrintPreset,
  RECIPE_STYLES,
  RECIPE_FORMATS,
  getPageGeometry,
  isDuplexFormat,
  type RecipePresentation,
} from '@/features/recipes/presentation'
import {
  paginateRecipeElement,
  pageGeometryViolations,
} from '@/features/recipes/presentation/pagination'
import { measurePrint } from '@/features/recipes/presentation/measure-print'
import { PreviewPanel } from '@/components/shell/PreviewPanel'
import { defaults, planExport, pixelSize } from '@/features/recipes/export/plan'
import {
  composeFace,
  encode,
  makePage,
  rasterize,
} from '@/features/recipes/export/render'
import { setDensity } from '@/features/recipes/export/density'
import '@/styles/index.css'

// Browser-only regression fixture. Never reads or writes the user's repository.
const recipe = createDemoRecipe()
const canvas = document.createElement('canvas')
canvas.width = 600
canvas.height = 400
const context = canvas.getContext('2d')!
context.fillStyle = '#e5d6bb'
context.fillRect(0, 0, 600, 400)
context.fillStyle = '#cb934d'
context.beginPath()
context.arc(300, 200, 170, 0, Math.PI * 2)
context.fill()
context.fillStyle = '#bb4735'
context.beginPath()
context.arc(300, 200, 150, 0, Math.PI * 2)
context.fill()
for (let i = 0; i < 8; i++) {
  context.fillStyle = i % 2 ? '#f6edcd' : '#466549'
  context.beginPath()
  context.arc(
    300 + Math.cos(i) * 100,
    200 + Math.sin(i) * 100,
    22,
    0,
    Math.PI * 2,
  )
  context.fill()
}
const image = canvas.toDataURL('image/png')
recipe.assets = [
  { ...pizzaRecipe.assets[0], id: 'cover', role: 'cover' },
  { ...pizzaRecipe.assets[0], id: 'step-image', role: 'step' },
]
recipe.steps[0].assetIds = ['step-image']
const imageUrls = { cover: image, 'step-image': image }
const longRecipe = {
  ...recipe,
  description: `${recipe.description}\n${'История домашнего рецепта. '.repeat(35)}`,
  steps: recipe.steps.map((step, i) => ({
    ...step,
    instruction: `${step.instruction}\n${`Длинный шаг ${i + 1}: аккуратно вымешивайте тесто и проверяйте его структуру. `.repeat(35)}`,
    note: `${step.note ?? ''} ${'Заметка к шагу. '.repeat(18)}`,
  })),
  notes: recipe.notes + ' Подробные заметки о приготовлении. '.repeat(100),
  tips: recipe.tips + ' Не торопитесь и проверяйте температуру. '.repeat(45),
}
const rootNode = document.getElementById('root')!
rootNode.innerHTML =
  '<label>Набор <select id="filter"><option value="all">Все форматы</option><option value="extreme">Длинные заголовки и эмодзи</option><option value="long-note">Long Note</option><option value="no-photo">A4 без фотографии</option><option value="long-token">A5 длинное слово</option></select></label><button id="run">Проверить все страницы</button><pre id="results">Готово к проверке</pre><div id="showcase"></div><div class="recipe-measurement"><div id="source"></div><div id="measure"></div></div>'
const sourceRoot = createRoot(document.getElementById('source')!)
const filter = document.querySelector<HTMLSelectElement>('#filter')!
filter.add(new Option('Экспорт PNG и JPEG', 'export'))
filter.add(new Option('Печатные макеты', 'print'))
const showRoot = createRoot(document.getElementById('showcase')!)
const host = document.getElementById('measure')!
const results = document.getElementById('results')!
const button = document.getElementById('run') as HTMLButtonElement
const delay = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
button.onclick = async () => {
  results.dataset.complete = 'false'
  button.disabled = true
  const report: Array<Record<string, unknown>> = []
  if (filter.value === 'print') {
    for (const styleId of RECIPE_STYLES) {
      for (const [preset, size] of [
        ['cut', 'a4'],
        ['duplex', 'a4'],
        ['duplex', 'a5'],
        ['classic', 'a4'],
        ['compact', 'a5'],
      ] as const) {
        const presentation = applyPrintPreset(
          { ...DEFAULT_PRESENTATION, styleId },
          preset,
          size,
        )
        const short = {
          ...recipe,
          title: 'Пицца',
          steps: recipe.steps
            .slice(0, 2)
            .map((step) => ({ ...step, assetIds: [] })),
          ingredientGroups: recipe.ingredientGroups.slice(0, 1),
          assets: [],
          notes: '',
          tips: '',
          nutrition: undefined,
        }
        const many = {
          ...longRecipe,
          title: 'Пицца с очень длинным названием '.repeat(15),
          ingredientGroups: Array.from({ length: 6 }, (_, groupIndex) => ({
            ...recipe.ingredientGroups[groupIndex % 2],
            id: 'group-' + groupIndex,
            ingredients: recipe.ingredientGroups[
              groupIndex % 2
            ].ingredients.map((item, itemIndex) => ({
              ...item,
              id: 'ingredient-' + groupIndex + '-' + itemIndex,
            })),
          })),
        }
        for (const sets of ['short', 'ordinary', 'long'] as const) {
          const current =
            sets === 'short' ? short : sets === 'ordinary' ? recipe : many
          const label = { styleId, preset, size, content: sets }
          try {
            flushSync(() =>
              sourceRoot.render(
                <RecipeRenderer
                  recipe={current}
                  presentation={presentation}
                  imageUrls={imageUrls}
                />,
              ),
            )
            const source = document.querySelector<HTMLElement>(
              '#source .recipe-paper',
            )!
            await document.fonts.ready
            await Promise.all(
              [...source.querySelectorAll('img')].map((img) => img.decode()),
            )
            const pages = measurePrint(source, host, presentation.print!)
            const getPage = makePage(source, pages)
            const geometry = getPageGeometry(
              presentation.formatId,
              presentation.orientation,
            )
            const text = []
            const stepText = new Map<string, string>()
            let photos = 0
            for (const [index, measured] of pages.entries()) {
              const paper = await getPage(index)
              host.replaceChildren(paper)
              const box = paper.getBoundingClientRect()
              const pxPerMm = 96 / 25.4
              if (
                Math.abs(box.width / pxPerMm - geometry.widthMm) > 0.05 ||
                Math.abs(box.height / pxPerMm - geometry.heightMm) > 0.05
              )
                throw new Error('Неправильный размер листа')
              const issues = pageGeometryViolations(paper)
              if (issues.length) throw new Error(issues.slice(0, 5).join(', '))
              if (preset === 'cut' || preset === 'duplex') {
                const front =
                  preset === 'cut'
                    ? paper.querySelector('[data-print-part=front]')
                    : measured.side === 'front'
                      ? paper
                      : null
                const back =
                  preset === 'cut'
                    ? paper.querySelector('[data-print-part=back]')
                    : measured.side === 'back'
                      ? paper
                      : null
                if (
                  front?.querySelector(
                    '.recipe-method,.recipe-notes,.recipe-callout',
                  ) ||
                  back?.querySelector(
                    '.recipe-ingredients,.recipe-nutrition,.recipe-intro,.recipe-cover',
                  )
                )
                  throw new Error('Содержимое попало на чужую сторону')
                if (
                  preset === 'cut' &&
                  (!front ||
                    !back ||
                    Math.abs(
                      front.getBoundingClientRect().width / pxPerMm - 148,
                    ) > 0.05)
                )
                  throw new Error('Некорректные карточки A5')
              }
              for (const node of paper.querySelectorAll(
                '.recipe-step-content,.recipe-ingredient-group li,.recipe-notes,.recipe-callout,.recipe-nutrition,.recipe-intro',
              )) {
                if (parseFloat(getComputedStyle(node).fontSize) < 10.65)
                  throw new Error('Мелкий основной текст')
              }
              photos += paper.querySelectorAll('img').length
              for (const item of paper.querySelectorAll<HTMLElement>(
                '.recipe-method li[data-anchor]',
              )) {
                const key = item.dataset.anchor!
                const instructions = Array.from(
                  item.querySelectorAll('p:not(.recipe-note)'),
                  (node) => node.textContent ?? '',
                ).join('')
                stepText.set(key, (stepText.get(key) ?? '') + instructions)
              }
              text.push(paper.textContent)
            }
            const compact = (value: string) => value.replace(/\s+/g, '')
            const combined = compact(text.join(''))
            for (const step of current.steps) {
              if (
                compact(stepText.get(step.id) ?? '') !==
                compact(step.instruction)
              )
                throw new Error('Изменён текст шага')
            }
            for (const { ingredients } of current.ingredientGroups) {
              for (const ingredient of ingredients) {
                if (!combined.includes(compact(ingredient.name)))
                  throw new Error('Потерян ингредиент')
              }
            }
            if (photos !== (sets === 'short' ? 0 : 2))
              throw new Error('Потеряна фотография')
            const target = preset === 'duplex' ? 2 : 1
            if (sets === 'short' && pages.length !== target)
              throw new Error('Короткий рецепт занял лишние листы')
            if (sets === 'long' && pages.length <= target)
              throw new Error('Отсутствует продолжение')
            report.push({
              ...label,
              pass: true,
              pages: pages.length,
              density: pages[0].density,
            })
          } catch (error) {
            report.push({ ...label, pass: false, error: String(error) })
          } finally {
            host.replaceChildren()
          }
          await delay()
        }
      }
    }
    results.textContent = JSON.stringify(
      report.filter((item) => !item.pass),
      null,
      2,
    )
    results.dataset.report = JSON.stringify(report)
    results.dataset.complete = 'true'
    button.disabled = false
    return
  }
  const orientations = ['portrait', 'landscape'] as const
  for (const styleId of RECIPE_STYLES)
    for (const formatId of RECIPE_FORMATS)
      for (const orientation of orientations)
        for (const content of ['demo', 'long'] as const) {
          if (formatId === 'a4-cut') continue
          const subset = (
            document.getElementById('filter') as HTMLSelectElement
          ).value
          if (subset === 'export' && content === 'long') continue
          if (
            ['no-photo', 'long-token'].includes(subset) &&
            (styleId !== 'monochrome' ||
              formatId !== (subset === 'no-photo' ? 'a4' : 'a5') ||
              orientation !== 'portrait' ||
              content !== 'demo')
          )
            continue
          if (
            (document.getElementById('filter') as HTMLSelectElement).value ===
              'long-note' &&
            formatId !== 'long-note'
          )
            continue
          if (
            orientation === 'landscape' &&
            !['a4', 'a5', 'a4-duplex', 'a5-duplex'].includes(formatId)
          )
            continue
          if (
            subset === 'extreme' &&
            (content === 'long' ||
              !['mini-card', 'a5-duplex', 'book-spread', 'long-note'].includes(
                formatId,
              ))
          )
            continue
          const presentation: RecipePresentation = {
            ...DEFAULT_PRESENTATION,
            imageFirst: subset !== 'extreme',
            styleId,
            formatId,
            orientation,
            typographyScale: content === 'long' ? 1.2 : 1,
          }
          const current =
            subset === 'extreme'
              ? {
                  ...recipe,
                  title: 'Х'.repeat(650),
                  steps: recipe.steps.map((step, i) =>
                    i
                      ? step
                      : {
                          ...step,
                          instruction:
                            '👩‍🍳'.repeat(360) + ' ' + step.instruction,
                        },
                  ),
                  ingredientGroups: recipe.ingredientGroups.map((group, i) =>
                    i ? group : { ...group, title: 'Тесто '.repeat(95) },
                  ),
                }
              : subset === 'long-token'
                ? {
                    ...recipe,
                    steps: recipe.steps.map((step, i) =>
                      i
                        ? step
                        : {
                            ...step,
                            instruction:
                              'X'.repeat(2400) + ' ' + step.instruction,
                          },
                    ),
                  }
                : content === 'demo'
                  ? recipe
                  : longRecipe
          const activeImages = subset === 'no-photo' ? {} : imageUrls
          try {
            flushSync(() =>
              sourceRoot.render(
                <RecipeRenderer
                  recipe={current}
                  presentation={presentation}
                  imageUrls={activeImages}
                />,
              ),
            )
            const source = document.querySelector<HTMLElement>(
              '#source .recipe-paper',
            )!
            await document.fonts.ready
            await Promise.all(
              [...source.querySelectorAll('img')].map((img) =>
                img.decode().catch(() => undefined),
              ),
            )
            const expected = [
              ...source.querySelectorAll('[data-layout-unit]'),
            ].map((node) => node.textContent ?? '')
            const pages = paginateRecipeElement(source, host, {
              duplex: isDuplexFormat(formatId),
            })
            if (formatId === 'long-note' && pages.length !== 1)
              throw new Error('Long Note was split')
            if (
              isDuplexFormat(formatId) &&
              (pages.length % 2 ||
                pages.some(
                  (page, i) =>
                    page.sheet !== Math.floor(i / 2) ||
                    page.side !== (i % 2 ? 'back' : 'front'),
                ))
            )
              throw new Error('Invalid duplex sequence')
            const text = expected.map(() => '')
            let images = 0
            for (const page of pages) {
              const node = source.cloneNode(true) as HTMLElement
              node.classList.toggle('recipe-side-front', page.side === 'front')
              node.classList.toggle('recipe-side-back', page.side === 'back')
              node.querySelector('[data-recipe-page-content]')!.innerHTML =
                page.html
              host.replaceChildren(node)
              const physical = getPageGeometry(formatId, orientation)
              const bounds = node.getBoundingClientRect()
              if (
                Math.abs(bounds.width - (physical.widthMm * 96) / 25.4) > 1 ||
                (!physical.adaptive &&
                  Math.abs(bounds.height - (physical.heightMm * 96) / 25.4) > 1)
              )
                throw new Error('Physical page dimensions changed')
              const errors = pageGeometryViolations(node)
              if (errors.length)
                throw new Error(`Geometry: ${errors.join(',')}`)
              for (const unit of node.querySelectorAll<HTMLElement>(
                '[data-layout-unit]',
              )) {
                if (
                  unit.textContent?.includes('�') ||
                  /[\ud800-\udfff]/u.test(unit.textContent ?? '')
                )
                  throw new Error('Invalid Unicode split')
                text[Number(unit.dataset.layoutId)] += unit.textContent ?? ''
              }
              images += node.querySelectorAll('img').length
            }
            if (expected.some((value, i) => value !== text[i]))
              throw new Error('Text changed, duplicated or missing')
            if (images !== source.querySelectorAll('img').length)
              throw new Error('Image missing or duplicated')
            if (subset === 'export') {
              const plan = planExport(
                presentation,
                pages.length,
                pages[0].heightPx,
                defaults(presentation),
              )
              const getPage = makePage(source, pages)
              const { width, height } = pixelSize(plan.paper, 96)
              for (const [i, face] of plan.faces.entries()) {
                const sheet = await composeFace(plan, face, getPage)
                if (
                  sheet.querySelector('[data-recipe-page-content]')
                    ?.textContent !==
                  new DOMParser().parseFromString(pages[i].html, 'text/html')
                    .body.textContent
                )
                  throw new Error('Export content changed')
                for (const mime of ['image/png', 'image/jpeg']) {
                  const canvas = await rasterize(sheet, plan, width, height)
                  const bytes = setDensity(await encode(canvas, mime, 0.94), 96)
                  const bitmap = await createImageBitmap(
                    new Blob([new Uint8Array(bytes)], { type: mime }),
                  )
                  if (bitmap.width !== width || bitmap.height !== height)
                    throw new Error('Wrong output dimensions')
                  if (pages[i].html) {
                    const sample = document.createElement('canvas')
                    const ctx = sample.getContext('2d')!
                    ctx.drawImage(bitmap, 0, 0, 300, 150)
                    const data = ctx.getImageData(0, 0, 300, 150).data
                    if (
                      !data.some(
                        (value, index) =>
                          index % 4 === 0 && Math.abs(value - data[0]) > 10,
                      )
                    )
                      throw new Error('Blank page')
                  }
                  bitmap.close()
                }
              }
            }
            report.push({
              styleId,
              formatId,
              orientation,
              content,
              pages: pages.length,
              pass: true,
            })
          } catch (error) {
            report.push({
              styleId,
              formatId,
              orientation,
              content,
              pass: false,
              error: String(error),
            })
          }
          results.textContent = JSON.stringify(
            {
              width: innerWidth,
              completed: report.length,
              failed: report.filter((item) => !item.pass).length,
              failures: report.filter((item) => !item.pass),
            },
            null,
            2,
          )
          await delay()
        }
  host.replaceChildren()
  results.dataset.complete = 'true'
  results.dataset.report = JSON.stringify(report)
  flushSync(() =>
    showRoot.render(
      <div style={{ height: '100vh', maxWidth: '100%' }}>
        <PreviewPanel
          recipe={recipe}
          imageUrls={
            (document.getElementById('filter') as HTMLSelectElement).value ===
            'no-photo'
              ? {}
              : imageUrls
          }
          presentation={{ ...DEFAULT_PRESENTATION, formatId: 'a4' }}
        />
      </div>,
    ),
  )
  button.disabled = false
}
