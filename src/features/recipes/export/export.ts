import { composeFace, encode, makePage, printFaces, rasterize } from './render'
import { setDensity } from './density'
import { fileStem, pixelSize, type Plan, type Settings } from './plan'
import type { MeasuredPage } from '@/features/recipes/presentation/pagination'

type Job = {
  source: HTMLElement
  pages: MeasuredPage[]
  title: string
  plan: Plan
  settings: Settings
  progress: (count: number) => void
  signal: AbortSignal
}

function download(data: Uint8Array, name: string, mime: string) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(data)], { type: mime }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function exportRecipe({
  source,
  pages,
  title,
  plan,
  settings,
  progress,
  signal,
}: Job) {
  const { output, dpi, quality } = settings
  const getPage = makePage(source, pages)
  if (output === 'print') return printFaces(plan, getPage, progress, signal)
  const stem = fileStem(title, settings)
  const { width, height } = pixelSize(plan.paper, dpi)
  const files: Record<string, Uint8Array> = {}
  const pdf = output === 'pdf' ? await import('pdf-lib') : null
  const doc = await pdf?.PDFDocument.create()
  const w = (plan.paper.widthMm * 72) / 25.4
  const h = (plan.paper.heightMm * 72) / 25.4
  if (doc && pdf) {
    if (h > 14400)
      throw new Error(
        'Для столь длинной заметки выберите многостраничный формат, например A4.',
      )
    doc.setTitle(title)
    doc.setCreator('33 RECIPE')
    const prefs = doc.catalog.getOrCreateViewerPreferences()
    prefs.setPrintScaling(pdf.PrintScaling.None)
    prefs.setDuplex(
      plan.flip === 'short'
        ? pdf.Duplex.DuplexFlipShortEdge
        : plan.flip === 'long'
          ? pdf.Duplex.DuplexFlipLongEdge
          : pdf.Duplex.Simplex,
    )
  } else if (height > 30000 || width * height > 32000000) {
    throw new Error(
      'Заметка слишком велика для одного изображения. Уменьшите разрешение или выберите PDF.',
    )
  }
  for (const [i, face] of plan.faces.entries()) {
    signal.throwIfAborted()
    const sheet = await composeFace(plan, face, getPage)
    signal.throwIfAborted()
    if (doc) {
      const page = doc.addPage([w, h])
      // Tile long notes without changing the PDF page count or cutting text.
      const maxRows = Math.min(8000, Math.floor(12000000 / width))
      for (let y = 0; y < height; y += maxRows) {
        signal.throwIfAborted()
        const rows = Math.min(maxRows, height - y)
        const canvas = await rasterize(sheet, plan, width, height, y, rows)
        const image = await doc.embedJpg(
          await encode(canvas, 'image/jpeg', 0.97),
        )
        page.drawImage(image, {
          x: 0,
          y: (h * (height - y - rows)) / height,
          width: w,
          height: (h * rows) / height,
        })
        await image.embed()
      }
    } else {
      const canvas = await rasterize(sheet, plan, width, height)
      const bytes = setDensity(
        await encode(canvas, 'image/' + output, quality),
        dpi,
      )
      const number = String(face.sheet + 1).padStart(3, '0')
      const side =
        settings.layout === 'pages' ? '' : face.back ? '-2-back' : '-1-front'
      const prefix =
        settings.layout === 'pages'
          ? ''
          : String(i + 1).padStart(3, '0') + '-sheet-'
      files[`${prefix}${number}${side}.${output}`] = bytes
    }
    progress(i + 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  signal.throwIfAborted()
  if (doc) {
    const bytes = await doc.save()
    signal.throwIfAborted()
    download(bytes, stem + '.pdf', 'application/pdf')
  } else if (plan.faces.length === 1) {
    download(Object.values(files)[0], stem + '.' + output, 'image/' + output)
  } else {
    const { zipSync } = await import('fflate')
    signal.throwIfAborted()
    download(
      zipSync(files, { level: 0 }),
      stem + '-' + output + '.zip',
      'application/zip',
    )
  }
}
