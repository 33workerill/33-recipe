import { useState } from 'react'
import {
  Check,
  Palette,
  SlidersHorizontal,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PrintLayoutControls } from '@/components/shell/PrintLayoutControls'
import {
  DEFAULT_PRESENTATION,
  FORMAT_LABELS,
  RECIPE_FORMATS,
  RECIPE_STYLES,
  STYLE_LABELS,
  loadPresentationPresets,
  savePresentationPresets,
  type RecipePresentation,
  type RecipePresentationPreset,
} from '@/features/recipes/presentation'

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex items-center justify-between min-h-8 cursor-pointer gap-4 text-sm">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 shrink-0 accent-primary"
      />
    </label>
  )
}

export function PresentationSettings({
  presentation,
  onChange,
}: {
  presentation: RecipePresentation
  onChange: (next: RecipePresentation) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [presets, setPresets] = useState<RecipePresentationPreset[]>(
    loadPresentationPresets,
  )
  const [presetName, setPresetName] = useState('')
  const [activePreset, setActivePreset] = useState('')
  const update = <K extends keyof RecipePresentation>(
    key: K,
    value: RecipePresentation[K],
  ) => {
    setActivePreset('')
    onChange({
      ...presentation,
      ...((key === 'formatId' || key === 'orientation') && {
        print: undefined,
      }),
      [key]: value,
    })
  }
  const reset = () => {
    setActivePreset('')
    onChange({ ...DEFAULT_PRESENTATION })
  }
  const persistPresets = (next: RecipePresentationPreset[]) => {
    setPresets(next)
    try {
      savePresentationPresets(next)
    } catch {
      /* Keep the current in-memory preset usable. */
    }
  }
  const selectedPreset = presets.find((preset) => preset.id === activePreset)
  const savePreset = () => {
    const name = presetName.trim()
    if (!name) return
    const preset = {
      id: crypto.randomUUID(),
      name,
      presentation: { ...presentation },
    }
    persistPresets([...presets, preset])
    setActivePreset(preset.id)
    setPresetName('')
  }

  return (
    <aside
      aria-label="Оформление"
      className="studio-settings"
      data-expanded={expanded}
    >
      <header className="studio-heading">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Palette className="size-4" />
          Оформление
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={reset}
        >
          <RotateCcw aria-hidden="true" /> Сбросить
        </Button>
      </header>
      <div className="studio-options">
        <div className="style-samples">
          <h3 className="mb-2.5 text-sm font-semibold">Стиль</h3>
          <div
            className="grid grid-cols-3 gap-x-2 gap-y-3"
            role="group"
            aria-label="Стили рецепта"
          >
            {RECIPE_STYLES.map((id) => (
              <button
                type="button"
                key={id}
                className="style-sample"
                aria-pressed={presentation.styleId === id}
                onClick={() => update('styleId', id)}
              >
                <span aria-hidden="true" className={'recipe-style-' + id}>
                  Aa
                  {presentation.styleId === id && (
                    <Check className="absolute top-1 right-1 size-3.5" />
                  )}
                </span>
                {STYLE_LABELS[id]}
              </button>
            ))}
          </div>
        </div>
        <div className="studio-quick">
          <label className="studio-style-select">
            <span className="sr-only">Стиль</span>
            <select
              aria-label="Стиль"
              value={presentation.styleId}
              onChange={(event) =>
                update(
                  'styleId',
                  event.target.value as RecipePresentation['styleId'],
                )
              }
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              {RECIPE_STYLES.map((style) => (
                <option key={style} value={style}>
                  {STYLE_LABELS[style]}
                </option>
              ))}
            </select>
          </label>
          <label
            className="studio-format"
            title={FORMAT_LABELS[presentation.formatId]}
          >
            <span>Формат</span>
            <select
              aria-label="Формат"
              value={presentation.formatId}
              onChange={(event) =>
                update(
                  'formatId',
                  event.target.value as RecipePresentation['formatId'],
                )
              }
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              {RECIPE_FORMATS.filter(
                (format) =>
                  format !== 'a4-cut' || presentation.formatId === format,
              ).map((format) => (
                <option key={format} value={format}>
                  {FORMAT_LABELS[format].split(' · ')[0]}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            size="icon"
            variant={expanded ? 'secondary' : 'outline'}
            className="studio-more"
            aria-expanded={expanded}
            aria-controls="style-details"
            title="Настройки оформления"
            aria-label="Настройки оформления"
            onClick={() => setExpanded((v) => !v)}
          >
            <SlidersHorizontal />
          </Button>
        </div>
        <div id="style-details" className="studio-details">
          <div className="studio-small-reset">
            <h2 className="text-sm font-semibold">Оформление</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Сбросить оформление"
              onClick={reset}
            >
              <RotateCcw />
              Сбросить
            </Button>
          </div>
          <PrintLayoutControls
            presentation={presentation}
            onChange={(next) => {
              setActivePreset('')
              onChange(next)
            }}
          />
          {!presentation.print &&
            ['a4', 'a5', 'a4-duplex', 'a5-duplex'].includes(
              presentation.formatId,
            ) && (
              <label className="block space-y-1.5 text-sm">
                Ориентация
                <select
                  aria-label="Ориентация"
                  value={presentation.orientation}
                  onChange={(event) =>
                    update(
                      'orientation',
                      event.target.value as RecipePresentation['orientation'],
                    )
                  }
                  className="h-10 w-full rounded-lg border border-input bg-background px-3"
                >
                  <option value="portrait">Книжная</option>
                  <option value="landscape">Альбомная</option>
                </select>
              </label>
            )}
          <div className="grid grid-cols-[minmax(0,1fr)_4rem] gap-3">
            <label className="order-last text-sm">
              Акцент
              <input
                aria-label="Цвет акцента"
                type="color"
                value={presentation.accentColor}
                onChange={(event) => update('accentColor', event.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background p-1"
              />
            </label>
            <label className="space-y-1.5 text-sm">
              Шрифтовая пара
              <select
                aria-label="Шрифтовая пара"
                value={presentation.fontPair}
                onChange={(event) =>
                  update(
                    'fontPair',
                    event.target.value as RecipePresentation['fontPair'],
                  )
                }
                className="h-10 w-full rounded-lg border border-input bg-background px-3"
              >
                <option value="modern">Современная</option>
                <option value="editorial">Редакционная</option>
                <option value="utility">Рабочая</option>
              </select>
            </label>
          </div>
          <label className="block space-y-2 text-sm">
            Размер текста · {Math.round(presentation.typographyScale * 100)}%
            <input
              aria-label="Масштаб типографики"
              type="range"
              min="85"
              max="120"
              step="5"
              value={Math.round(presentation.typographyScale * 100)}
              onChange={(event) =>
                update('typographyScale', Number(event.target.value) / 100)
              }
              className="w-full accent-primary"
            />
          </label>
          <div className="grid gap-2 border-t border-border pt-3">
            <label className="space-y-1.5 text-sm">
              Заполнение фотографий
              <select
                value={presentation.imageFit}
                onChange={(event) =>
                  update(
                    'imageFit',
                    event.target.value as RecipePresentation['imageFit'],
                  )
                }
                className="h-10 w-full rounded-lg border border-input bg-background px-3"
              >
                <option value="cover">Заполнить рамку</option>
                <option value="contain">Показать целиком</option>
              </select>
            </label>
            <Toggle
              label="Фото в начале макета"
              checked={presentation.imageFirst}
              onChange={(value) => update('imageFirst', value)}
            />
          </div>
          <div className="border-t border-border pt-3">
            <p className="mb-2 text-sm font-semibold">Отображение разделов</p>
            <div className="grid gap-0.5">
              <Toggle
                label="Пищевая ценность"
                checked={presentation.showNutrition}
                onChange={(value) => update('showNutrition', value)}
              />
              <Toggle
                label="Заметки"
                checked={presentation.showNotes}
                onChange={(value) => update('showNotes', value)}
              />
              <Toggle
                label="Советы"
                checked={presentation.showTips}
                onChange={(value) => update('showTips', value)}
              />
              <Toggle
                label="Фото шагов"
                checked={presentation.showStepImages}
                onChange={(value) => update('showStepImages', value)}
              />
            </div>
          </div>
          <div className="space-y-3 border-t border-border pt-3">
            <p className="text-sm font-semibold">Пресеты оформления</p>
            <label className="sr-only" htmlFor="recipe-preset-select">
              Сохранённые пресеты
            </label>
            <select
              id="recipe-preset-select"
              value={activePreset}
              onChange={(event) => {
                setActivePreset(event.target.value)
                const preset = presets.find(
                  (item) => item.id === event.target.value,
                )
                if (preset) onChange({ ...preset.presentation })
              }}
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              <option value="">Выберите пресет</option>
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Название пресета"
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              placeholder="Название нового пресета"
              maxLength={40}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!presetName.trim()}
                onClick={savePreset}
              >
                Сохранить пресет
              </Button>
              {selectedPreset && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!presetName.trim()}
                    onClick={() =>
                      persistPresets(
                        presets.map((item) =>
                          item.id === selectedPreset.id
                            ? { ...item, name: presetName.trim() }
                            : item,
                        ),
                      )
                    }
                  >
                    Переименовать
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Удалить пресет ${selectedPreset.name}`}
                    onClick={() => {
                      persistPresets(
                        presets.filter((item) => item.id !== selectedPreset.id),
                      )
                      setActivePreset('')
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
