import { useEffect, useRef, useState, type RefObject } from 'react'
import { Download, FileDown, Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  FORMAT_LABELS,
  STYLE_LABELS,
  type RecipePresentation,
} from '@/features/recipes/presentation'
import type { MeasuredPage } from '@/features/recipes/presentation/pagination'
import {
  canFold,
  defaults,
  pixelSize,
  planExport,
  type Settings,
} from '@/features/recipes/export/plan'

type Props = {
  title: string
  pages: MeasuredPage[]
  style: RecipePresentation
  source: RefObject<HTMLDivElement | null>
  current: number
  missingPhotos: boolean
}
const selectClass =
  'mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm'
const formats = { pdf: 'PDF', png: 'PNG', jpeg: 'JPEG', print: 'Печать' }

export function ExportDialog(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={!props.pages.length}>
          <FileDown />
          Экспорт
        </Button>
      </DialogTrigger>
      {open && props.pages.length > 0 && <Options {...props} />}
    </Dialog>
  )
}

function Options({
  title,
  style,
  pages,
  source,
  current,
  missingPhotos,
}: Props) {
  const [settings, set] = useState(() => defaults(style))
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const change = (patch: Partial<Settings>) => {
    set((prev) => ({ ...prev, ...patch }))
    setError('')
    setMessage('')
  }
  const busy = progress !== null
  const { layout, output, pass, edge, dpi, page } = settings
  const plan = planExport(style, pages.length, pages[0].heightPx, settings)
  const { width, height } = pixelSize(plan.paper, dpi)
  const image = output === 'png' || output === 'jpeg'
  const archive = image && plan.faces.length > 1
  const run = async () => {
    if (controller.current) return
    const paper = source.current?.querySelector<HTMLElement>('.recipe-paper')
    if (!paper) return
    const task = new AbortController()
    controller.current = task
    setProgress(0)
    setError('')
    setMessage('')
    try {
      const { exportRecipe } = await import('@/features/recipes/export/export')
      task.signal.throwIfAborted()
      await exportRecipe({
        source: paper,
        pages,
        title,
        plan,
        settings,
        progress: setProgress,
        signal: task.signal,
      })
      setMessage(
        output === 'print'
          ? 'Запрос печати передан браузеру.'
          : 'Файл подготовлен. Проверьте загрузки браузера.',
      )
    } catch (cause) {
      if (!task.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : 'Не удалось подготовить файл. Попробуйте меньшее разрешение.',
        )
    } finally {
      controller.current = null
      setProgress(null)
    }
  }
  return (
    <DialogContent
      showCloseButton={false}
      className="max-h-[90svh] overflow-y-auto p-5 sm:max-w-md sm:p-6"
    >
      <DialogHeader className="pr-7">
        <DialogTitle className="text-lg font-semibold">
          Экспорт рецепта
        </DialogTitle>
        <DialogDescription>
          {STYLE_LABELS[style.styleId]} ·{' '}
          {FORMAT_LABELS[style.formatId].split(' · ')[0]} · Страниц в рецепте —{' '}
          {pages.length}
        </DialogDescription>
      </DialogHeader>
      <DialogClose asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Закрыть экспорт"
          className="absolute top-3 right-3"
        >
          <X />
        </Button>
      </DialogClose>
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        <div
          role="group"
          aria-label="Формат экспорта"
          className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1"
        >
          {(Object.keys(formats) as Settings['output'][]).map((key) => (
            <Button
              type="button"
              key={key}
              size="sm"
              variant={output === key ? 'outline' : 'ghost'}
              className="min-w-0 px-1"
              aria-pressed={output === key}
              onClick={() => change({ output: key })}
            >
              {formats[key]}
            </Button>
          ))}
        </div>
        <label>
          Раскладка
          <select
            aria-label="Раскладка"
            className={selectClass}
            value={layout}
            onChange={(e) =>
              change({
                layout: e.target.value as Settings['layout'],
                pass: 'all',
                page: null,
              })
            }
          >
            <option value="pages">Страницы по порядку</option>
            {style.formatId !== 'long-note' && style.formatId !== 'a4-cut' && (
              <option value="duplex">Двусторонняя печать</option>
            )}
            {canFold(style) && <option value="booklet">Брошюра A4 → A5</option>}
          </select>
        </label>
        {layout === 'pages' && pages.length > 1 && (
          <label>
            Страницы
            <select
              aria-label="Страницы"
              className={selectClass}
              value={page ?? 'all'}
              onChange={(e) =>
                change({
                  page:
                    e.target.value === 'all' ? null : Number(e.target.value),
                })
              }
            >
              <option value="all">Все страницы</option>
              {pages.map((item, i) => (
                <option value={i} key={i}>
                  Страница {i + 1}
                  {item.side !== 'single'
                    ? item.side === 'back'
                      ? ' · Оборотная'
                      : ' · Лицевая'
                    : ''}
                  {i === current ? ' · На экране' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {layout !== 'pages' && (
          <label>
            Порядок печати
            <select
              aria-label="Порядок печати"
              className={selectClass}
              value={pass}
              onChange={(e) =>
                change({ pass: e.target.value as Settings['pass'] })
              }
            >
              <option value="all">Обе стороны по порядку</option>
              <option value="front">Только лицевые</option>
              <option value="back">Только оборотные</option>
              <option value="back-reverse">Оборотные в обратном порядке</option>
            </select>
          </label>
        )}
        {layout === 'duplex' && (
          <label>
            Переворот
            <select
              aria-label="Переворот"
              className={selectClass}
              value={edge}
              onChange={(e) =>
                change({ edge: e.target.value as Settings['edge'] })
              }
            >
              <option value="long">По длинному краю</option>
              <option value="short">По короткому краю</option>
            </select>
          </label>
        )}
        {output !== 'print' && (
          <label>
            Разрешение
            <select
              aria-label="Разрешение"
              className={selectClass}
              value={dpi}
              onChange={(e) => change({ dpi: Number(e.target.value) })}
            >
              {[96, 150, 300].map((value) => (
                <option value={value} key={value}>
                  {value} dpi
                </option>
              ))}
            </select>
          </label>
        )}
        {output === 'jpeg' && (
          <label>
            Качество JPEG · {Math.round(settings.quality * 100)}%
            <input
              aria-label="Качество JPEG"
              className="mt-2 w-full accent-primary"
              type="range"
              min={60}
              max={100}
              value={Math.round(settings.quality * 100)}
              onChange={(e) =>
                change({ quality: Number(e.target.value) / 100 })
              }
            />
          </label>
        )}
      </fieldset>
      <div className="grid min-w-0 gap-2 rounded-xl bg-muted p-3 text-xs leading-5 text-muted-foreground">
        <p className="font-semibold text-foreground tabular-nums">
          {Math.round(plan.paper.widthMm * 10) / 10} ×{' '}
          {Math.round(plan.paper.heightMm * 10) / 10} мм
          {output !== 'print' && ` · ${width} × ${height} px`} ·{' '}
          {image ? 'Файлов' : 'Страниц'} — {plan.faces.length}
        </p>
        {layout === 'booklet' && (
          <>
            <p>
              Сложите стопку A4 пополам. Первый лист снаружи. Пустые места
              дополняют тетрадь до четырёх страниц на лист.
            </p>
            <div className="grid max-h-32 grid-cols-2 gap-2 overflow-y-auto">
              {plan.faces.map((face) => (
                <div
                  key={face.sheet + '-' + face.back}
                  className="rounded-lg border border-border bg-background p-1 text-center"
                >
                  {face.sheet + 1} · {face.back ? 'Оборот' : 'Лицевая'}
                  <div className="grid grid-cols-2 divide-x border-t font-semibold text-foreground">
                    {face.slots.map((n, i) => (
                      <span key={i}>{n === null ? '—' : n + 1}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {!canFold(style) && (
          <p>Для брошюры выберите A4 или A5 в книжной ориентации.</p>
        )}
        {layout !== 'pages' && (
          <p>
            {pass === 'all'
              ? 'В настройках принтера включите двустороннюю печать с переворотом'
              : 'Печатайте лицевые и оборотные стороны отдельно. Переверните стопку'}{' '}
            по{' '}
            {layout === 'booklet' || edge === 'short'
              ? 'короткому'
              : 'длинному'}{' '}
            краю. Масштаб 100%, одна страница на лист
            {layout === 'booklet' ? ', без режима брошюры в драйвере' : ''}.
          </p>
        )}
        {style.formatId === 'long-note' && (
          <p>
            Длинная заметка сохраняется одной страницей. Для обычного принтера
            выберите A4 или A5.
          </p>
        )}
        {archive && <p>Все изображения будут в одном ZIP-архиве.</p>}
        {output === 'pdf' && (
          <p>
            PDF сохраняет страницы как изображения. Для выделяемого текста
            выберите «Печать» и сохраните в PDF.
          </p>
        )}
        {missingPhotos && (
          <p className="text-destructive">
            Часть фотографий недоступна. В файл попадут только видимые в
            предпросмотре.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive wrap-anywhere">
          {error}
        </p>
      )}
      <div role="status" className="empty:hidden text-xs text-muted-foreground">
        {busy
          ? `Подготовка страниц · ${progress} из ${plan.faces.length}`
          : message}
      </div>
      {busy ? (
        <Button variant="outline" onClick={() => controller.current?.abort()}>
          Отменить
        </Button>
      ) : (
        <Button onClick={() => void run()}>
          {output === 'print' ? (
            <>
              <Printer />
              Открыть печать
            </>
          ) : (
            <>
              <Download />
              Скачать {archive ? 'ZIP' : formats[output]}
            </>
          )}
        </Button>
      )}
    </DialogContent>
  )
}
