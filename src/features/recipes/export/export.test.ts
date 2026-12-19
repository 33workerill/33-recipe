import { afterEach, describe, expect, it, vi } from 'vitest'
import { Duplex, PDFDocument, PrintScaling } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { DEFAULT_PRESENTATION } from '@/features/recipes/presentation'
import { defaults, planExport, type Settings } from './plan'
import { exportRecipe } from './export'

// Use the real serializer, ZIP and PDF writer. Only browser canvas encoding
// is replaced here. The browser matrix exercises the actual codecs.
vi.mock('./render', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./render')>()),
  rasterize: vi.fn(async () => document.createElement('canvas')),
  encode: vi.fn(async () =>
    Uint8Array.of(
      255,
      216,
      255,
      192,
      0,
      11,
      8,
      0,
      1,
      0,
      1,
      1,
      1,
      17,
      0,
      255,
      217,
    ),
  ),
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(patch: Partial<Settings> = {}) {
  const style = {
    ...DEFAULT_PRESENTATION,
    formatId: 'a4' as const,
    orientation: 'portrait' as const,
    print: undefined,
  }
  const settings = { ...defaults(style), layout: 'booklet' as const, ...patch }
  const pages = Array.from({ length: 5 }, (_, i) => ({
    html: '<p>' + i + '</p>',
    side: 'single' as const,
    sheet: i,
    heightPx: 1122,
  }))
  const plan = planExport(style, pages.length, 1122, settings)
  const controller = new AbortController()
  const link = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {})
  const url = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:local')
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: url,
      revokeObjectURL: vi.fn(),
    }),
  )
  const job = {
    source: document.createElement('article'),
    title: 'Пицца',
    pages,
    settings,
    plan,
    signal: controller.signal,
    progress: vi.fn(),
  }
  const bytes = async () =>
    new Uint8Array(await url.mock.calls[0][0].arrayBuffer())
  return { job, link, bytes, controller }
}

describe('export files', () => {
  it('writes a single booklet PDF with correct physical sheets and print preferences', async () => {
    const { job, bytes, link } = setup()
    await exportRecipe(job)
    expect(link).toHaveBeenCalledOnce()
    const doc = await PDFDocument.load(await bytes())
    expect(doc.getTitle()).toBe('Пицца')
    expect(doc.getPageCount()).toBe(4)
    const page = doc.getPage(0)
    expect((page.getWidth() * 25.4) / 72).toBeCloseTo(297)
    expect((page.getHeight() * 25.4) / 72).toBeCloseTo(210)
    const prefs = doc.catalog.getOrCreateViewerPreferences()
    expect(prefs.getDuplex()).toBe(Duplex.DuplexFlipShortEdge)
    expect(prefs.getPrintScaling()).toBe(PrintScaling.None)
  })
  it('keeps manual pass order in archive filenames', async () => {
    const { job, link, bytes } = setup({ output: 'jpeg', pass: 'back-reverse' })
    await exportRecipe(job)
    expect(link).toHaveBeenCalledOnce()
    expect(Object.keys(unzipSync(await bytes()))).toEqual([
      '001-sheet-002-2-back.jpeg',
      '002-sheet-001-2-back.jpeg',
    ])
  })
  it('cancels a multi-page export without a partial download', async () => {
    const { job, controller, link } = setup({ output: 'jpeg' })
    job.progress.mockImplementationOnce(() => controller.abort())
    await expect(exportRecipe(job)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(link).not.toHaveBeenCalled()
  })
})
