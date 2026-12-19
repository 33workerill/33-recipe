import { Button } from '@/components/ui/button'
import {
  applyPrintPreset,
  PRINT_DENSITIES,
  PRINT_PRESETS,
  type PrintPreset,
  type PrintSettings,
  type RecipePresentation,
} from '@/features/recipes/presentation'

const densityLabels = {
  comfortable: 'Comfortable',
  balanced: 'Balanced',
  compact: 'Compact',
  ultra: 'Ultra Compact',
}

const selectClass =
  'h-9 w-full rounded-lg border border-input bg-background px-2'

export function PrintLayoutControls({
  presentation,
  onChange,
}: {
  presentation: RecipePresentation
  onChange: (presentation: RecipePresentation) => void
}) {
  const settings = presentation.print
  const select = (preset: PrintPreset, size?: 'a4' | 'a5') =>
    onChange(applyPrintPreset(presentation, preset, size))
  const update = (patch: Partial<PrintSettings>) => {
    if (settings)
      onChange({ ...presentation, print: { ...settings, ...patch } })
  }
  const size = presentation.formatId === 'a5-duplex' ? 'a5' : 'a4'

  return (
    <div className="space-y-3 border-b border-border pb-3">
      <label className="space-y-1.5">
        Печатный макет
        <select
          aria-label="Печатный макет"
          className={selectClass}
          value={settings?.preset ?? ''}
          onChange={(event) => {
            const value = event.target.value
            if (value) select(value as PrintPreset)
            else
              onChange({
                ...presentation,
                formatId:
                  settings?.preset === 'cut' ? 'a4' : presentation.formatId,
                print: undefined,
              })
          }}
        >
          <option value="">Свободный формат</option>
          {Object.entries(PRINT_PRESETS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {settings && (
        <>
          {settings.preset === 'duplex' && (
            <label>
              Размер листа
              <select
                aria-label="Размер листа"
                value={size}
                className={selectClass}
                onChange={(event) =>
                  select('duplex', event.target.value as 'a4' | 'a5')
                }
              >
                <option value="a4">A4 · книжная</option>
                <option value="a5">A5 · книжная</option>
              </select>
            </label>
          )}
          <label className="flex min-h-8 items-center justify-between gap-2">
            Smart Fit
            <input
              type="checkbox"
              checked={settings.autoFit}
              className="size-4 accent-primary"
              onChange={(event) => update({ autoFit: event.target.checked })}
            />
          </label>
          <label>
            {settings.autoFit ? 'Начальная плотность' : 'Плотность'}
            <select
              aria-label="Плотность"
              value={settings.density}
              className={selectClass}
              onChange={(event) =>
                update({
                  density: event.target.value as PrintSettings['density'],
                })
              }
            >
              {PRINT_DENSITIES.map((id) => (
                <option key={id} value={id}>
                  {densityLabels[id]}
                </option>
              ))}
            </select>
          </label>
          <Slider
            label="Размер фото"
            value={settings.photoScale}
            min={60}
            max={140}
            step={5}
            unit="%"
            onChange={(photoScale) => update({ photoScale })}
          />
          <Slider
            label={
              settings.preset === 'cut'
                ? 'Поля слева'
                : settings.preset === 'duplex'
                  ? 'Поля лицевой'
                  : 'Поля'
            }
            value={settings.marginMm}
            min={5}
            max={18}
            unit=" мм"
            onChange={(marginMm) => update({ marginMm })}
          />
          {(settings.preset === 'cut' || settings.preset === 'duplex') && (
            <Slider
              label={settings.preset === 'cut' ? 'Поля справа' : 'Поля оборота'}
              value={settings.backMarginMm}
              min={5}
              max={18}
              unit=" мм"
              onChange={(backMarginMm) => update({ backMarginMm })}
            />
          )}
          {settings.preset === 'cut' && (
            <label className="flex min-h-8 items-center justify-between gap-2">
              Линия разреза
              <input
                type="checkbox"
                checked={settings.cutLine}
                className="size-4 accent-primary"
                onChange={(event) => update({ cutLine: event.target.checked })}
              />
            </label>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => select(settings.preset, size)}
          >
            Сбросить макет
          </Button>
        </>
      )}
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit: string
  onChange: (value: number) => void
}) {
  return (
    <label>
      {label} · {value}
      {unit}
      <input
        type="range"
        aria-label={label}
        className="w-full accent-primary"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}
