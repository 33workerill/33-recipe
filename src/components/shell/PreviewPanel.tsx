import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import { ChevronLeft, ChevronRight, Expand, Shrink } from 'lucide-react'
import { ExportDialog } from '@/components/shell/ExportDialog'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { RecipeRenderer } from '@/features/recipes/presentation/RecipeRenderer'
import {
  FORMAT_LABELS,
  PRINT_PRESETS,
  applyPrintPreset,
  getPageGeometry,
  isDuplexFormat,
  type RecipePresentation,
} from '@/features/recipes/presentation'
import type { Recipe } from '@/features/recipes/model'
import { usePagination } from '@/features/recipes/presentation/use-pagination'

type ZoomMode = 'fit' | 'width' | 'manual' | '100'
type DuplexView = 'front' | 'back' | 'both'
const zoomStops = [25, 50, 75, 100, 125, 140]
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
  focusTarget,
  onPresentationChange,
}: {
  recipe: Recipe | null
  imageUrls: Record<string, string>
  focusTarget?: { id: string } | null
  presentation: RecipePresentation
  onPresentationChange?: (presentation: RecipePresentation) => void
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit')
  const [manualZoom, setManualZoom] = useState(100)
  const [duplexView, setDuplexView] = useState<DuplexView>('front')
  const [large, setLarge] = useState(false)
  const [manual, setManual] = useState<{
    target: typeof focusTarget
    page: number
  } | null>(null)
  const {
    sourceRef,
    measurementRef,
    pages: measuredPages,
    ready,
    error,
    displayedStyle,
  } = usePagination(recipe, presentation, imageUrls)
  const duplex = isDuplexFormat(presentation.formatId)
  const wide = useSyncExternalStore(subscribeWidth, isWide)
  const spread = presentation.formatId === 'book-spread' && wide
  const stride = duplex || spread ? 2 : 1
  const pages = Math.max(1, Math.ceil(measuredPages.length / stride))
  const print = displayedStyle.print
  const printContinues = Boolean(print && pages > 1)
  // Manual page/side stays selected until the user focuses another recipe field.
  const follow =
    focusTarget && manual?.target !== focusTarget ? focusTarget.id : null
  const index = follow
    ? measuredPages.findIndex((page) => page.anchors?.includes(follow))
    : -1
  const pageIndex = index >= 0 ? index : (manual?.page ?? 0)
  const activePageIndex = Math.min(Math.floor(pageIndex / stride), pages - 1)
  const start = activePageIndex * stride
  const setPageIndex = (page: number) =>
    setManual({ target: focusTarget, page })
  const view =
    wide && duplexView === 'both'
      ? 'both'
      : index >= 0
        ? index % 2 === 0
          ? 'front'
          : 'back'
        : duplexView === 'both'
          ? 'front'
          : duplexView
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

  useLayoutEffect(() => {
    const node = viewportRef.current
    if (!node) return
    node.scrollTop = 0
    node.scrollLeft = 0
  }, [start, view, zoomMode])

  useLayoutEffect(() => {
    const node = viewportRef.current
    if (!node || !follow || index < 0) return
    const element = Array.from(
      node.querySelectorAll<HTMLElement>('[data-anchor]'),
    ).find((el) => el.dataset.anchor === follow)
    if (!element) return
    const box = element.getBoundingClientRect(),
      viewport = node.getBoundingClientRect()
    if (
      box.top < viewport.top ||
      box.top > viewport.bottom - 32 ||
      (box.height < node.clientHeight && box.bottom > viewport.bottom)
    )
      node.scrollTop += box.top - viewport.top - 16
    if (box.left < viewport.left || box.left > viewport.right - 32)
      node.scrollLeft += box.left - viewport.left - 16
  }, [follow, focusTarget, index, scale, measuredPages])

  return (
    <aside
      aria-label="Предпросмотр рецепта"
      aria-busy={Boolean(recipe && !ready)}
      className="studio-preview h-full"
      data-large={large}
    >
      <header>
        <div className="studio-heading">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-base font-semibold">Предпросмотр</h2>
            <span className="truncate text-xs text-muted-foreground">
              {presentation.print
                ? PRINT_PRESETS[presentation.print.preset]
                : FORMAT_LABELS[presentation.formatId].split(' · ')[0]}
            </span>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="studio-enlarge ml-auto"
            aria-pressed={large}
            aria-label={
              large ? 'Уменьшить область листа' : 'Увеличить область листа'
            }
            onClick={() => setLarge((v) => !v)}
          >
            {large ? <Shrink /> : <Expand />}
          </Button>
          <ExportDialog
            title={recipe?.title || 'Рецепт'}
            style={presentation}
            pages={ready ? measuredPages : []}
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
        <div className="studio-toolbar">
          <div
            className="flex min-w-0 items-center gap-1.5"
            role="group"
            aria-label="Масштаб страницы"
          >
            <select
              aria-label="Масштаб страницы"
              className="rounded-md bg-muted px-1.5 py-1.5 text-xs"
              value={zoomMode === 'manual' ? String(manualZoom) : zoomMode}
              onChange={(e) => {
                const value = e.target.value
                if (value === 'fit' || value === 'width' || value === '100') {
                  setZoomMode(value)
                } else {
                  setManualZoom(Number(value))
                  setZoomMode('manual')
                }
              }}
            >
              <option value="fit">Вместить</option>
              <option value="width">По ширине</option>
              {zoomStops.map((n) => (
                <option key={n} value={String(n)}>
                  {n}%
                </option>
              ))}

              {zoomMode === 'manual' && !zoomStops.includes(manualZoom) && (
                <option value={String(manualZoom)}>{manualZoom}%</option>
              )}
            </select>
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
              className="studio-zoom w-16 accent-primary"
            />
            <span className="studio-zoom min-w-9 text-xs tabular-nums text-muted-foreground">
              {Math.round(scale * 100)}%
            </span>
          </div>
          {duplex && (
            <div
              role="group"
              aria-label="Сторона двустороннего листа"
              className="studio-sides flex gap-1"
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
                    aria-label={label}
                    aria-pressed={view === value}
                    onClick={() => {
                      setPageIndex(start)
                      setDuplexView(value)
                    }}
                  >
                    <span className="studio-full">{label}</span>
                    <span className="studio-short" aria-hidden="true">
                      {value === 'front'
                        ? 'Лицо'
                        : value === 'back'
                          ? 'Оборот'
                          : 'Обе'}
                    </span>
                  </Button>
                ))}
            </div>
          )}
          {pages > 1 && (
            <nav
              aria-label="Страницы рецепта"
              className="studio-pages flex items-center justify-center gap-1"
            >
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Предыдущий лист"
                disabled={activePageIndex === 0}
                onClick={() => {
                  setDuplexView(view)
                  setPageIndex(start - stride)
                }}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span
                aria-live="polite"
                className="whitespace-nowrap text-xs tabular-nums"
              >
                <span className="studio-full">
                  {spread ? 'Разворот' : 'Лист'}{' '}
                </span>
                {activePageIndex + 1} / {pages}
              </span>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Следующий лист"
                disabled={activePageIndex >= pages - 1}
                onClick={() => {
                  setDuplexView(view)
                  setPageIndex(start + stride)
                }}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </nav>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {error}
          </p>
        )}
        {ready && printContinues && (
          <div className="flex flex-wrap items-center gap-x-2 px-3 pb-2 text-xs text-muted-foreground">
            <p role="status">
              Рецепт занимает {pages} л. Продолжение уже в макете и экспорте.
            </p>
            {onPresentationChange && print && (
              <button
                type="button"
                className="rounded underline underline-offset-2"
                onClick={() =>
                  onPresentationChange(
                    print.preset === 'compact'
                      ? applyPrintPreset(presentation, 'classic')
                      : applyPrintPreset(presentation, 'duplex', 'a4'),
                  )
                }
                hidden={
                  print.preset === 'duplex' &&
                  presentation.formatId === 'a4-duplex'
                }
              >
                {print.preset === 'compact'
                  ? 'Попробовать 33 CLASSIC'
                  : 'Попробовать 33 DUPLEX A4'}
              </button>
            )}
          </div>
        )}
        {duplex && pages > 1 && !print && (
          <p
            role="status"
            className="studio-warning text-center text-xs text-muted-foreground"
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
        className="recipe-preview-viewport min-h-0 flex-1 overflow-auto p-3"
      >
        <div className="recipe-preview-pages">
          {(!recipe || measuredPages.length > 0) &&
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
                  presentation={displayedStyle}
                  pageIndex={duplex ? activePageIndex : index}
                  side={measuredPages[index]?.side ?? 'single'}
                  density={measuredPages[index]?.density}
                  pageHtml={
                    measuredPages[index]?.html ?? (recipe ? '' : undefined)
                  }
                />
              </div>
            ))}
        </div>
      </div>
      {recipe && !ready && !measuredPages.length && !error && (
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
                  density={page.density}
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
