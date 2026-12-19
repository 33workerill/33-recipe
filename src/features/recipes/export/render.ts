import css from '@/styles/recipe.css?raw'
import type { MeasuredPage } from '@/features/recipes/presentation/pagination'
import type { Plan, Face } from './plan'
import { placement } from './plan'

// Same physical units and recipe rules as the editor, isolated from its theme,
// UI zoom, shadow and toolbar. Match the preflight used by the source article.
const rules = `
*{box-sizing:border-box;margin:0;padding:0;border:0 solid}
h1,h2,h3{font-size:inherit;font-weight:inherit}
img{display:block;max-width:100%;height:auto;vertical-align:middle}
.object-contain{object-fit:contain}.object-cover{object-fit:cover}
.recipe-paper{font-synthesis:none;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased}
${css}
.recipe-paper{box-shadow:none}
`

function inlineImage(url: string): Promise<string> {
  if (url.startsWith('data:image/')) return Promise.resolve(url)
  if (!url.startsWith('blob:'))
    throw new Error('Недоступный источник фотографии.')
  return fetch(url).then(async (response) => {
    if (!response.ok) throw new Error('Не удалось прочитать фотографию.')
    const blob = await response.blob()
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () =>
        reject(new Error('Не удалось подготовить фотографию.'))
      reader.onload = () => resolve(String(reader.result))
      reader.readAsDataURL(blob)
    })
  })
}

export function makePage(source: HTMLElement, pages: MeasuredPage[]) {
  const images = new Map<string, Promise<string>>()
  return async (index: number) => {
    const page = pages[index]
    const paper = source.cloneNode(false) as HTMLElement
    paper.classList.toggle('recipe-side-front', page.side === 'front')
    paper.classList.toggle('recipe-side-back', page.side === 'back')
    paper.dataset.side = page.side
    if (page.density) paper.dataset.density = page.density
    paper.dataset.pageNumber = String(page.sheet + 1)
    paper.removeAttribute('aria-label')
    paper.removeAttribute('data-recipe-title')
    // Only the escaped, measured DOM from the renderer is used here.
    const content = document.createElement('div')
    content.className = 'recipe-page-content'
    content.dataset.recipePageContent = ''
    content.innerHTML = page.html
    const footer = document.createElement('footer')
    footer.className = 'recipe-page-number'
    footer.textContent =
      String(page.sheet + 1) +
      (page.side === 'single'
        ? ''
        : page.side === 'front'
          ? ' · Лицевая'
          : ' · Оборотная')
    paper.append(content, footer)
    for (const img of paper.querySelectorAll('img')) {
      const url = img.src
      if (!images.has(url)) images.set(url, inlineImage(url))
      img.src = await images.get(url)!
      await img.decode()
    }
    return paper
  }
}

export type PageFactory = ReturnType<typeof makePage>

export async function composeFace(
  plan: Plan,
  face: Face,
  getPage: PageFactory,
) {
  const sheet = document.createElement('div')
  sheet.style.cssText = `position:relative;background:white;width:${plan.paper.widthMm}mm;height:${plan.paper.heightMm}mm`
  for (const [slot, index] of face.slots.entries()) {
    if (index === null) continue
    const { x, y, scale } = placement(plan, slot)
    const paper = await getPage(index)
    Object.assign(paper.style, {
      position: 'absolute',
      left: x + 'mm',
      top: y + 'mm',
      transformOrigin: 'top left',
      transform: 'scale(' + scale + ')',
    })
    sheet.append(paper)
  }
  return sheet
}

export async function rasterize(
  sheet: HTMLElement,
  plan: Plan,
  width: number,
  height: number,
  offset = 0,
  rows = height,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = rows
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx)
    throw new Error('Не хватает памяти для изображения. Уменьшите разрешение.')
  const style = document.createElement('style')
  style.textContent = rules
  const xml = new XMLSerializer()
  const w = (plan.paper.widthMm * 96) / 25.4
  const h = (plan.paper.heightMm * 96) / 25.4
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${rows}" viewBox="0 ${(offset * h) / height} ${w} ${(rows * h) / height}" preserveAspectRatio="none"><foreignObject width="${Math.ceil(w) + 1}" height="${Math.ceil(h) + 1}">${xml.serializeToString(style)}${xml.serializeToString(sheet)}</foreignObject></svg>`
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, width, rows)
  ctx.drawImage(img, 0, 0)
  return canvas
}

export async function encode(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number,
) {
  try {
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) =>
          result
            ? resolve(result)
            : reject(
                new Error(
                  'Не удалось создать изображение. Уменьшите разрешение.',
                ),
              ),
        mime,
        quality,
      ),
    )
    if (blob.type !== mime)
      throw new Error('Браузер не поддерживает выбранный формат.')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function printFaces(
  plan: Plan,
  getPage: PageFactory,
  progress: (value: number) => void,
  signal: AbortSignal,
) {
  const frame = document.createElement('iframe')
  frame.title = 'Печатная версия рецепта'
  frame.style.cssText =
    'position:fixed;left:-200vw;top:0;width:100vw;height:100vh;border:0'
  document.body.append(frame)
  const cleanup = () => frame.remove()
  try {
    const doc = frame.contentDocument!
    const win = frame.contentWindow!
    const style = doc.createElement('style')
    const { widthMm, heightMm } = plan.paper
    style.textContent =
      rules +
      `
      @page{size:${widthMm}mm ${heightMm}mm;margin:0}
      body{print-color-adjust:exact;-webkit-print-color-adjust:exact}
      body>section{break-inside:avoid;break-after:page;height:${heightMm - 0.25}mm;position:relative}
      body>section:last-child{break-after:auto}
      body>section>svg{display:block}
    `
    doc.head.append(style)
    for (const [i, face] of plan.faces.entries()) {
      signal.throwIfAborted()
      const section = doc.createElement('section')
      // A replaced SVG viewport is one printable object. Chromium otherwise
      // paginates a transformed A4 article at its original, unscaled height.
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
      const box = doc.createElementNS(svg.namespaceURI, 'foreignObject')
      svg.setAttribute('width', widthMm + 'mm')
      svg.setAttribute('height', heightMm - 0.25 + 'mm')
      svg.setAttribute(
        'viewBox',
        `0 0 ${(widthMm * 96) / 25.4} ${(heightMm * 96) / 25.4}`,
      )
      box.setAttribute('width', '100%')
      box.setAttribute('height', '100%')
      box.append(await composeFace(plan, face, getPage))
      svg.append(box)
      section.append(svg)
      doc.body.append(section)
      progress(i + 1)
    }
    await doc.fonts.ready
    await Promise.all([...doc.images].map((image) => image.decode()))
    signal.throwIfAborted()
    win.addEventListener('afterprint', () => setTimeout(cleanup, 500), {
      once: true,
    })
    setTimeout(cleanup, 300000)
    win.focus()
    win.print()
  } catch (error) {
    cleanup()
    throw error
  }
}
