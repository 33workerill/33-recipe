import { useRef, useState } from 'react'
import { Copy, FileUp, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  buildRecipeImportPrompt,
  parseRecipeImport,
} from '@/features/recipes/ai-import/prompt'
import { RecipeModelError, type Recipe } from '@/features/recipes/model'

type Props = {
  onImport: (recipe: Recipe) => Promise<void>
  compact?: boolean
}

function inspect(text: string) {
  try {
    return { recipe: parseRecipeImport(text) }
  } catch (error) {
    if (error instanceof RecipeModelError) {
      return {
        error:
          error.code === 'invalid_json'
            ? 'Вставьте один корректный JSON-объект рецепта без Markdown и пояснений.'
            : error.message,
        issues: error.issues,
      }
    }
    return { error: 'Не удалось проверить данные рецепта.' }
  }
}

export function RecipeImportDialog({ onImport, compact }: Props) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('')
  const [json, setJson] = useState('')
  const [checked, setChecked] = useState<ReturnType<typeof inspect> | null>(
    null,
  )
  const [filename, setFilename] = useState('')
  const [prompt, setPrompt] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const pending = useRef(false)
  const latestPrompt = useRef(0)
  const [copied, setCopied] = useState(false)

  const updateJson = (value: string) => {
    setJson(value)
    setChecked(null)
    setFilename('')
    setError('')
  }

  const copyPrompt = async () => {
    if (!source.trim()) return
    const request = ++latestPrompt.current
    const value = buildRecipeImportPrompt(source)
    setPrompt(value)
    setCopied(false)
    try {
      await navigator.clipboard.writeText(value)
      if (request === latestPrompt.current) setCopied(true)
    } catch {
      // The prompt remains available for manual copying.
    }
  }

  const readFile = async (selected: File) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const text = await selected.text()
      setFilename(selected.name)
      setJson(text)
      setChecked(inspect(text))
    } catch {
      setError(
        'Не удалось прочитать файл. Выберите его ещё раз или вставьте JSON.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const submit = async () => {
    if (pending.current || !json.trim()) return
    const result = checked ?? inspect(json)
    setChecked(result)
    setError('')
    if (!result.recipe) return
    pending.current = true
    setBusy(true)
    try {
      await onImport(result.recipe)
      latestPrompt.current++
      setOpen(false)
      setSource('')
      setPrompt('')
      setCopied(false)
      updateJson('')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Не удалось импортировать рецепт.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || !pending.current) setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={compact ? 'sm' : 'default'}
          aria-label="AI Import"
          title="AI Import"
        >
          <Sparkles aria-hidden="true" />
          <span>AI Import</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-none flex-col sm:max-w-3xl">
        <DialogHeader className="pr-10">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles aria-hidden="true" className="size-4" /> AI Import
          </DialogTitle>
          <DialogDescription>
            Скопируй промпт в нейросеть, затем вставь её ответ или выбери
            готовый JSON-файл.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4 pb-1">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="min-w-0 space-y-2.5">
              <Label htmlFor="ai-recipe-source">Исходный текст рецепта</Label>
              <Textarea
                id="ai-recipe-source"
                className="field-sizing-fixed min-h-44 resize-y"
                placeholder="Вставь рецепт целиком"
                value={source}
                onChange={(event) => {
                  latestPrompt.current++
                  setSource(event.target.value)
                  setPrompt('')
                  setCopied(false)
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={!source.trim()}
                onClick={() => void copyPrompt()}
              >
                <Copy aria-hidden="true" /> Скопировать промпт
              </Button>
              {copied && (
                <p role="status" className="text-xs text-muted-foreground">
                  Промпт скопирован.
                </p>
              )}
              {prompt && !copied && (
                <div className="space-y-2">
                  <Label htmlFor="ai-recipe-prompt">
                    Выдели и скопируй промпт вручную
                  </Label>
                  <Textarea
                    id="ai-recipe-prompt"
                    value={prompt}
                    readOnly
                    className="field-sizing-fixed h-28 font-mono text-sm"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
              )}
            </div>
            <div className="min-w-0 space-y-2.5">
              <Label htmlFor="ai-recipe-json">JSON рецепта</Label>
              <Textarea
                id="ai-recipe-json"
                className="field-sizing-fixed min-h-44 resize-y font-mono"
                placeholder={'{ "schemaVersion": … }'}
                value={json}
                disabled={busy}
                aria-invalid={!!checked?.error}
                aria-describedby={
                  checked?.error ? 'ai-recipe-errors' : undefined
                }
                onChange={(event) => updateJson(event.target.value)}
              />
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => {
                  const selected = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (selected) void readFile(selected)
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  <FileUp aria-hidden="true" /> Выбрать JSON-файл
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !json.trim()}
                  onClick={() => {
                    setError('')
                    setChecked(inspect(json))
                  }}
                >
                  Проверить
                </Button>
              </div>
              {filename && (
                <p className="text-xs break-all text-muted-foreground">
                  {filename}
                </p>
              )}
            </div>
          </div>
          {checked?.error && (
            <div
              id="ai-recipe-errors"
              role="alert"
              className="space-y-1 rounded-lg border border-destructive/40 p-3 text-sm wrap-anywhere text-destructive"
            >
              <p>{checked.error}</p>
              <ul className="list-disc space-y-1 pl-5">
                {checked.issues?.slice(0, 6).map((issue, index) => (
                  <li key={index}>
                    <code>{issue.path.join('.') || 'JSON'}</code> ·{' '}
                    {issue.message}
                  </li>
                ))}
              </ul>
              {(checked.issues?.length ?? 0) > 6 && (
                <p>Всего ошибок: {checked.issues?.length}</p>
              )}
            </div>
          )}
          {checked?.recipe && (
            <p
              role="status"
              className="rounded-lg border border-border p-3 text-sm wrap-anywhere"
            >
              Готов к импорту · {checked.recipe.title || 'Рецепт без названия'}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter className="shrink-0">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={busy}>
              Закрыть
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={busy || !json.trim() || !!checked?.error}
            onClick={() => void submit()}
          >
            {busy ? 'Обработка…' : 'Импортировать рецепт'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
