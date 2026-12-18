import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ExportDialog } from '@/components/shell/ExportDialog'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { RecipeRenderer } from '@/features/recipes/presentation/RecipeRenderer'
import {
  FORMAT_LABELS,
  getPageGeometry,
  isDuplexFormat,
  type RecipePresentation,
} from '@/features/recipes/presentation'
import type { Recipe } from '@/features/recipes/model'
import { usePagination } from '@/features/recipes/presentation/use-pagination'

type ZoomMode = 'fit' | 'width' | 'manual' | '100'
type DuplexView = 'front' | 'back' | 'both'
const pxPerMm = 96 / 25.4

const wideQuery = '(min-width: 640px)'
function subscribeWidth(notify: () => void) {
  const media = window.matchMedia?.(wideQuery)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}
const isWide = () => window.matchMedia?.(wideQuery).matches ?? false

export function PreviewPanel({
  recipe,
  imageUrls,
  presentation,
}: {
  recipe: Recipe | null
  imageUrls: Record<string, string>
  presentation: RecipePresentation
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit')
  const [manualZoom, setManualZoom] = useState(100)
  const [duplexView, setDuplexView] = useState<DuplexView>('front')
  const [pageIndex, setPageIndex] = useState(0)
  const {
    sourceRef,
    measurementRef,
    pages: measuredPages,
    ready,
    error,
  } = usePagination(recipe, presentation, imageUrls)
  const duplex = isDuplexFormat(presentation.formatId)
  const wide = useSyncExternalStore(subscribeWidth, isWide)
  const spread = presentation.formatId === 'book-spread' && wide
  const stride = duplex || spread ? 2 : 1
  const pages = Math.max(1, Math.ceil(measuredPages.length / stride))
  const activePageIndex = Math.min(Math.floor(pageIndex / stride), pages - 1)
  const start = activePageIndex * stride
  const view = !wide && duplexView === 'both' ? 'front' : duplexView
  const visiblePages =
    spread || (duplex && view === 'both')
      ? [start, start + 1]
      : [start + (duplex && view === 'back' ? 1 : 0)]
  const geometry = getPageGeometry(
    presentation.formatId,
    presentation.orientation,
  )
  const pageWidth = geometry.widthMm * pxPerMm
  const pageHeight = geometry.adaptive
    ? (measuredPages[0]?.heightPx ?? 900)
    : geometry.heightMm * pxPerMm
  useEffect(() => {
    const node = viewportRef.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      setViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const widthScale = viewport.width
    ? Math.max(
        0.01,
        (viewport.width - (visiblePages.length - 1) * 16 - 1) /
          (pageWidth * visiblePages.length),
      )
    : 1
  const fitScale = Math.min(
    widthScale,
    geometry.adaptive || !viewport.height ? 1 : viewport.height / pageHeight,
    1,
  )
  const scale =
    zoomMode === '100'
      ? 1
      : zoomMode === 'manual'
        ? manualZoom / 100
        : zoomMode === 'width'
          ? Math.min(1.4, widthScale)
          : fitScale

  useEffect(() => {
    const node = viewportRef.current
    if (!node) return
    node.scrollTop = 0
    node.scrollLeft = 0
  }, [start, view, zoomMode])

  return (
    <aside
      aria-label="Предпросмотр рецепта"
      aria-busy={Boolean(recipe && !ready)}
      className="flex h-[calc(100svh-8rem)] min-h-[520px] md:h-[calc(100svh-4rem)] min-w-0 flex-col bg-muted/40 xl:sticky xl:top-0 xl:h-svh"
    >
      <header className="border-b border-border px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="type-caption text-muted-foreground">
              {FORMAT_LABELS[presentation.formatId].split(' · ')[0]}
              {['a4', 'a5', 'a4-duplex', 'a5-duplex'].includes(
                presentation.formatId,
              ) &&
                (presentation.orientation === 'portrait'
                  ? ' · Книжная'
                  : ' · Альбомная')}
            </p>
            <h2 className="mt-1 text-base font-semibold wrap-anywhere">
              {recipe?.title && recipe.title.length <= 45
                ? recipe.title
                : 'Предпросмотр рецепта'}
            </h2>
          </div>
          <ExportDialog
            title={recipe?.title || 'Рецепт'}
            style={presentation}
            pages={measuredPages}
            source={sourceRef}
            current={visiblePages[0]}
            missingPhotos={
              !!recipe?.assets.some(
                (asset) =>
                  (asset.role !== 'step' || presentation.showStepImages) &&
                  !imageUrls[asset.id],
              )
            }
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
            role="group"
            aria-label="Масштаб страницы"
          >
            <Button
              size="sm"
              variant={zoomMode === 'fit' ? 'secondary' : 'ghost'}
              onClick={() => setZoomMode('fit')}
            >
              Вместить
            </Button>
            <Button
              size="sm"
              variant={zoomMode === 'width' ? 'secondary' : 'ghost'}
              onClick={() => setZoomMode('width')}
            >
              По ширине
            </Button>
            <Button
              size="sm"
              variant={zoomMode === '100' ? 'secondary' : 'ghost'}
              onClick={() => setZoomMode('100')}
            >
              100%
            </Button>
            <label className="sr-only" htmlFor="preview-manual-zoom">
              Ручной масштаб
            </label>
            <input
              id="preview-manual-zoom"
              aria-label="Ручной масштаб"
              type="range"
              min="5"
              max="140"
              step="5"
              value={
                zoomMode === 'manual' ? manualZoom : Math.round(scale * 100)
              }
              onChange={(event) => {
                setManualZoom(Number(event.target.value))
                setZoomMode('manual')
              }}
              className="ml-1 w-14 sm:w-20 accent-primary"
            />
            <span className="min-w-10 text-xs tabular-nums text-muted-foreground">
              {Math.round(scale * 100)}%
            </span>
          </div>
          {duplex && (
            <div
              role="group"
              aria-label="Сторона двустороннего листа"
              className="flex rounded-lg border border-border bg-background p-1"
            >
              {(
                [
                  ['front', 'Лицевая'],
                  ['back', 'Оборотная'],
                  ['both', 'Обе'],
                ] as const
              )
                .filter(([value]) => wide || value !== 'both')
                .map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={view === value ? 'secondary' : 'ghost'}
                    aria-pressed={view === value}
                    onClick={() => setDuplexView(value)}
                  >
                    {label}
                  </Button>
                ))}
            </div>
          )}
        </div>
        {pages > 1 && (
          <nav
            aria-label="Страницы рецепта"
            className="mt-3 flex items-center justify-center gap-3"
          >
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Предыдущий лист"
              disabled={activePageIndex === 0}
              onClick={() => setPageIndex(start - stride)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span aria-live="polite" className="text-sm tabular-nums">
              {spread ? 'Разворот' : 'Лист'} {activePageIndex + 1} из {pages}
            </span>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Следующий лист"
              disabled={activePageIndex >= pages - 1}
              onClick={() => setPageIndex(start + stride)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </nav>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {error}
          </p>
        )}
        {duplex && pages > 1 && (
          <p
            role="status"
            className="mt-1 text-center text-xs text-muted-foreground"
          >
            Рецепт занимает несколько двусторонних листов.
          </p>
        )}
      </header>
      <div
        ref={viewportRef}
        tabIndex={0}
        aria-label="Область просмотра листа"
        role="region"
        className="recipe-preview-viewport min-h-0 flex-1 overflow-auto p-4 sm:p-6"
      >
        <div className="recipe-preview-pages">
          {(!recipe || ready) &&
            !error &&
            visiblePages.map((index) => (
              <div
                className="recipe-preview-frame"
                key={index}
                style={
                  {
                    width: `${pageWidth * scale}px`,
                    height: `${pageHeight * scale}px`,
                    '--preview-scale': scale,
                  } as CSSProperties
                }
              >
                <RecipeRenderer
                  recipe={recipe}
                  imageUrls={imageUrls}
                  presentation={presentation}
                  pageIndex={duplex ? activePageIndex : index}
                  side={measuredPages[index]?.side ?? 'single'}
                  pageHtml={
                    measuredPages[index]?.html ?? (recipe ? '' : undefined)
                  }
                />
              </div>
            ))}
        </div>
      </div>
      {recipe && !ready && !error && (
        <p className="p-4 text-sm">Компоновка страниц…</p>
      )}
      {createPortal(
        <div className="recipe-measurement" aria-hidden="true" inert>
          <div ref={sourceRef}>
            <RecipeRenderer
              recipe={recipe}
              imageUrls={imageUrls}
              presentation={presentation}
            />
          </div>
          <div ref={measurementRef} />
          <div
            data-pagination-audit
            data-layout-status={error ? 'error' : ready ? 'ready' : 'pending'}
          >
            {import.meta.env.DEV &&
              measuredPages.map((page, index) => (
                <RecipeRenderer
                  key={index}
                  recipe={recipe}
                  imageUrls={imageUrls}
                  presentation={presentation}
                  pageIndex={page.sheet}
                  side={page.side}
                  pageHtml={page.html}
                />
              ))}
          </div>
        </div>,
        document.body,
      )}
    </aside>
  )
}
