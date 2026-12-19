import { flushSync } from 'react-dom'
import { useRef, useState, type ReactNode } from 'react'
import {
  Camera,
  FileText,
  FlaskConical,
  ListOrdered,
  NotebookPen,
  Save,
  Plus,
  Scale,
  X,
} from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { IngredientEditor } from '@/components/shell/IngredientEditor'
import { NumericField } from '@/components/shell/NumericField'
import { StepEditor } from '@/components/shell/StepEditor'
import { ImageManager } from '@/components/shell/ImageManager'
import { RecipeImportDialog } from '@/components/shell/RecipeImportDialog'
import type { SaveStatus } from '@/features/recipes/data/use-recipe-workspace'
import {
  validateCompleteRecipe,
  validateDraftRecipe,
  type Recipe,
} from '@/features/recipes/model'

type Props = {
  recipe: Recipe | null
  status: SaveStatus
  error: string | null
  onChange: (change: (recipe: Recipe) => void) => void
  onSave: () => void
  onCreate: () => void
  onImportRecipe: (recipe: Recipe) => Promise<void>
  onAddDemo?: () => void
  imageUrls: Record<string, string>
  onAddImage: (
    file: File,
    role: 'cover' | 'gallery' | 'step',
    stepId?: string,
    replaceId?: string,
  ) => Promise<void>
  onRemoveImage: (id: string) => Promise<void>
  onRemoveStep: (id: string) => Promise<void>
  onAltChange: (id: string, value: string) => void
  onReorderImage: (id: string, offset: -1 | 1) => void
  onFocusTarget: (id: string) => void
}

const sections = [
  ['basics', 'Основная информация', FileText],
  ['ingredients', 'Ингредиенты', Scale],
  ['steps', 'Приготовление', ListOrdered],
  ['photos', 'Фотографии', Camera],
  ['extra', 'Дополнительно', NotebookPen],
] as const

function EditorSection({
  index,
  summary,
  children,
}: {
  index: number
  summary?: string
  children: ReactNode
}) {
  const [value, title, Icon] = sections[index]
  return (
    <AccordionItem value={value} data-section={value} className="border-border">
      <AccordionTrigger className="items-center gap-2.5 py-3.5 hover:no-underline hover:text-muted-foreground">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="flex-1 text-left font-semibold">{title}</span>
        {summary && (
          <span className="text-xs font-normal text-muted-foreground">
            {summary}
          </span>
        )}
      </AccordionTrigger>
      <AccordionContent className="px-1 pb-5">{children}</AccordionContent>
    </AccordionItem>
  )
}

function TagEditor({
  recipe,
  onChange,
}: {
  recipe: Recipe
  onChange: Props['onChange']
}) {
  const [tag, setTag] = useState('')
  const add = () => {
    const value = tag.trim()
    if (
      !value ||
      recipe.tags.some(
        (existing) =>
          existing.toLocaleLowerCase() === value.toLocaleLowerCase(),
      )
    )
      return
    onChange((draft) => {
      draft.tags.push(value)
    })
    setTag('')
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="recipe-new-tag">Теги</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="recipe-new-tag"
          className="min-w-[110px] flex-1"
          value={tag}
          placeholder="Например, семейный"
          onChange={(event) => setTag(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add}>
          <Plus /> Добавить
        </Button>
      </div>
      {recipe.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {recipe.tags.map((value, index) => (
            <span
              key={`${value}-${index}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full wrap-anywhere border border-border bg-surface px-3 py-1 text-xs"
            >
              {value}
              <button
                type="button"
                aria-label={`Удалить тег ${value}`}
                className="rounded-full p-1 focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() =>
                  onChange((draft) => {
                    draft.tags.splice(index, 1)
                  })
                }
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function ExtraFields({
  recipe,
  onChange,
}: {
  recipe: Recipe
  onChange: Props['onChange']
}) {
  const setOptional = (
    key: 'servings' | 'preparationTimeMinutes' | 'cookingTimeMinutes',
    value?: number,
  ) =>
    onChange((draft) => {
      if (value === undefined) delete draft[key]
      else draft[key] = value
    })
  const setNutrition = (
    key: 'calories' | 'protein' | 'fat' | 'carbohydrates',
    value?: number,
  ) =>
    onChange((draft) => {
      if (draft.nutrition) {
        if (value === undefined) delete draft.nutrition[key]
        else draft.nutrition[key] = value
      }
    })
  return (
    <div className="space-y-6">
      <div className="grid gap-4 @min-[310px]:grid-cols-2">
        <NumericField
          id="recipe-servings"
          label="Порции"
          value={recipe.servings}
          min={0.01}
          onChange={(value) => setOptional('servings', value)}
        />
        <div className="space-y-1.5">
          <Label htmlFor="recipe-difficulty">Сложность</Label>
          <select
            id="recipe-difficulty"
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            value={recipe.difficulty ?? ''}
            onChange={(event) =>
              onChange((draft) => {
                if (event.target.value)
                  draft.difficulty = event.target.value as NonNullable<
                    Recipe['difficulty']
                  >
                else delete draft.difficulty
              })
            }
          >
            <option value="">Не выбрана</option>
            <option value="easy">Легко</option>
            <option value="medium">Средне</option>
            <option value="hard">Сложно</option>
          </select>
        </div>
        <NumericField
          id="recipe-prep"
          label="Подготовка, мин"
          value={recipe.preparationTimeMinutes}
          onChange={(value) => setOptional('preparationTimeMinutes', value)}
        />
        <NumericField
          id="recipe-cook"
          label="Приготовление, мин"
          value={recipe.cookingTimeMinutes}
          onChange={(value) => setOptional('cookingTimeMinutes', value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="recipe-tips">Советы</Label>
        <Textarea
          id="recipe-tips"
          value={recipe.tips}
          rows={3}
          onChange={(event) =>
            onChange((draft) => {
              draft.tips = event.target.value
            })
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="recipe-notes">Личные заметки</Label>
        <Textarea
          id="recipe-notes"
          value={recipe.notes}
          rows={3}
          onChange={(event) =>
            onChange((draft) => {
              draft.notes = event.target.value
            })
          }
        />
      </div>
      <div className="rounded-xl border border-border bg-background p-4 sm:p-5">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={!!recipe.nutrition}
            onChange={(event) =>
              onChange((draft) => {
                if (event.target.checked)
                  draft.nutrition = { basis: 'per_serving' }
                else delete draft.nutrition
              })
            }
            className="size-4 accent-primary"
          />
          Пищевая ценность
        </label>
        {recipe.nutrition && (
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nutrition-basis">Основание расчёта</Label>
              <select
                id="nutrition-basis"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                value={recipe.nutrition.basis}
                onChange={(event) =>
                  onChange((draft) => {
                    if (draft.nutrition)
                      draft.nutrition.basis = event.target.value as NonNullable<
                        Recipe['nutrition']
                      >['basis']
                  })
                }
              >
                <option value="per_serving">На порцию</option>
                <option value="per_100g">На 100 г</option>
                <option value="per_recipe">На весь рецепт</option>
              </select>
            </div>
            <div className="grid gap-4 @min-[310px]:grid-cols-2">
              <NumericField
                id="nutrition-calories"
                label="Калории"
                value={recipe.nutrition.calories}
                onChange={(value) => setNutrition('calories', value)}
              />
              <NumericField
                id="nutrition-protein"
                label="Белки, г"
                value={recipe.nutrition.protein}
                onChange={(value) => setNutrition('protein', value)}
              />
              <NumericField
                id="nutrition-fat"
                label="Жиры, г"
                value={recipe.nutrition.fat}
                onChange={(value) => setNutrition('fat', value)}
              />
              <NumericField
                id="nutrition-carbs"
                label="Углеводы, г"
                value={recipe.nutrition.carbohydrates}
                onChange={(value) => setNutrition('carbohydrates', value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Значения вводятся вручную и не рассчитываются автоматически.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function EditorWorkspace({
  recipe,
  status,
  error,
  onChange,
  onSave,
  onCreate,
  onImportRecipe,
  onAddDemo,
  imageUrls,
  onAddImage,
  onRemoveImage,
  onRemoveStep,
  onAltChange,
  onReorderImage,
  onFocusTarget,
}: Props) {
  const editor = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(['basics'])
  const revealSection = (name: string) => {
    const section = editor.current?.querySelector<HTMLElement>(
      '[data-section="' + name + '"]',
    )
    if (section && editor.current) {
      section.querySelector('button')?.focus({ preventScroll: true })
      editor.current.scrollTop = section.offsetTop
    }
  }
  const jumpTo = (name: string) => {
    if (!name) return
    flushSync(() =>
      setExpanded((prev) => (prev.includes(name) ? prev : [...prev, name])),
    )
    revealSection(name)
  }
  const complete = recipe ? validateCompleteRecipe(recipe) : null
  const draft = recipe ? validateDraftRecipe(recipe) : null
  const statusText = {
    changes: 'Изменения',
    saving: 'Сохранение…',
    saved: 'Сохранено',
    error: 'Ошибка сохранения',
  }[status]
  if (!recipe)
    return (
      <main
        aria-label="Редактор рецепта"
        className="mx-auto w-full max-w-2xl px-5 py-10"
      >
        <h1 className="text-2xl font-semibold tracking-tight">
          Редактор рецепта
        </h1>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-9 rounded-2xl border border-dashed border-border bg-surface px-6 py-14 text-center">
          <h2 className="text-lg font-semibold">Здесь начнётся ваш рецепт</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            Черновики хранятся только в этом браузере. Сохраните резервную копию
            в настройках.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button type="button" variant="primary" onClick={onCreate}>
              <Plus /> Новый рецепт
            </Button>
            <RecipeImportDialog onImport={onImportRecipe} />
            {onAddDemo && (
              <Button type="button" variant="outline" onClick={onAddDemo}>
                <FlaskConical /> Добавить тестовый рецепт
              </Button>
            )}
          </div>
        </div>
      </main>
    )
  return (
    <main aria-label="Редактор рецепта" className="studio-editor">
      <header className="studio-heading">
        <div className="min-w-0 flex-1">
          <h1
            className="truncate text-base font-semibold tracking-tight"
            title={recipe.title}
          >
            {recipe.title || 'Новый рецепт'}
          </h1>
          <div className="studio-state mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span>{complete?.success ? 'Рецепт' : 'Черновик'}</span>·
            <span
              role="status"
              className={status === 'error' ? 'text-destructive' : ''}
            >
              {statusText}
            </span>
          </div>
        </div>
        <RecipeImportDialog compact onImport={onImportRecipe} />
        <Button
          variant="outline"
          size="sm"
          aria-label="Сохранить рецепт"
          title="Сохранить рецепт"
          onClick={onSave}
          disabled={status === 'saving'}
        >
          <Save />
          <span>Сохранить</span>
        </Button>
      </header>
      <div className="studio-editor-tools">
        <span className="text-xs font-semibold text-muted-foreground">
          Содержание
        </span>
        <select
          aria-label="Перейти к разделу"
          value=""
          onChange={(e) => jumpTo(e.target.value)}
          className="max-w-[65%] truncate rounded-md bg-background px-2 py-1.5 text-xs"
        >
          <option value="" disabled>
            К разделу…
          </option>
          {sections.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <div
        ref={editor}
        className="studio-fields"
        onFocus={(event) => {
          const field = event.target
          if (!field.matches('input,textarea,select')) return
          const anchor =
            field.closest<HTMLElement>('[data-edit-target]')?.dataset.editTarget
          if (anchor) onFocusTarget(anchor)
          else if (field.id.startsWith('nutrition-')) onFocusTarget('nutrition')
          else if (['recipe-tips', 'recipe-notes'].includes(field.id))
            onFocusTarget(field.id)
          else if (field.id !== 'recipe-new-tag') onFocusTarget('intro')
        }}
      >
        {error && (
          <div
            role="alert"
            className="my-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
          >
            <p>{error}</p>
            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={onSave}
            >
              Повторить сохранение
            </Button>
          </div>
        )}
        {draft && !draft.success && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-destructive/40 p-4 text-sm text-destructive"
          >
            <p className="font-medium">Проверьте данные черновика:</p>
            <ul className="mt-2 list-disc pl-5">
              {draft.issues.slice(0, 5).map((issue, index) => (
                <li key={index}>
                  {issue.path.join(' → ') || 'Рецепт'}: {issue.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Accordion
          type="multiple"
          value={expanded}
          onValueChange={(next) => {
            const added = next.find((id) => !expanded.includes(id))
            if (added) jumpTo(added)
            else setExpanded(next)
          }}
        >
          <EditorSection index={0}>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="recipe-title">Название</Label>
                <Input
                  id="recipe-title"
                  value={recipe.title}
                  placeholder="Например, семейный пирог"
                  onChange={(event) =>
                    onChange((draft) => {
                      draft.title = event.target.value
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="recipe-description">Описание</Label>
                <Textarea
                  id="recipe-description"
                  value={recipe.description}
                  rows={3}
                  placeholder="Короткая история или описание блюда"
                  onChange={(event) =>
                    onChange((draft) => {
                      draft.description = event.target.value
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="recipe-category">Категория</Label>
                <Input
                  id="recipe-category"
                  value={recipe.category}
                  placeholder="Например, выпечка"
                  onChange={(event) =>
                    onChange((draft) => {
                      draft.category = event.target.value
                    })
                  }
                />
              </div>
              <TagEditor recipe={recipe} onChange={onChange} />
            </div>
          </EditorSection>
          <EditorSection
            index={1}
            summary={String(
              recipe.ingredientGroups.reduce(
                (n, g) => n + g.ingredients.length,
                0,
              ),
            )}
          >
            <IngredientEditor recipe={recipe} change={onChange} />
          </EditorSection>
          <EditorSection index={2} summary={String(recipe.steps.length)}>
            <StepEditor
              recipe={recipe}
              change={onChange}
              imageUrls={imageUrls}
              onAddPhoto={(file, stepId) => onAddImage(file, 'step', stepId)}
              onRemovePhoto={onRemoveImage}
              onRemoveStep={onRemoveStep}
            />
          </EditorSection>
          <EditorSection index={3} summary={String(recipe.assets.length)}>
            <ImageManager
              recipe={recipe}
              urls={imageUrls}
              onAdd={(file, role, replaceId) =>
                onAddImage(file, role, undefined, replaceId)
              }
              onRemove={onRemoveImage}
              onAltChange={onAltChange}
              onReorder={(id, offset) => onReorderImage(id, offset)}
            />
          </EditorSection>
          <EditorSection index={4} summary="Время, КБЖУ, заметки">
            <ExtraFields recipe={recipe} onChange={onChange} />
          </EditorSection>
        </Accordion>
      </div>
    </main>
  )
}
