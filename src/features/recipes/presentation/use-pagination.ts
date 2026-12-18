import { useEffect, useRef, useState } from 'react'
import type { Recipe } from '@/features/recipes/model'
import { isDuplexFormat } from './layout'
import { paginateRecipeElement, type MeasuredPage } from './pagination'
import type { RecipePresentation } from './types'

export function usePagination(
  recipe: Recipe | null,
  presentation: RecipePresentation,
  imageUrls: Record<string, string>,
) {
  const sourceRef = useRef<HTMLDivElement>(null)
  const measurementRef = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<{
    key: string
    pages: MeasuredPage[]
    error: string
  }>({ key: '', pages: [], error: '' })
  // Ignore timestamps from autosave. Scheduling by rendered content coalesces
  // keystrokes and prevents duplicate passes when the workspace refreshes.
  const key = JSON.stringify([
    recipe && { ...recipe, updatedAt: undefined },
    presentation,
    imageUrls,
  ])
  const duplex = isDuplexFormat(presentation.formatId)
  const enabled = Boolean(recipe)
  useEffect(() => {
    let cancelled = false
    const source =
      sourceRef.current?.querySelector<HTMLElement>('.recipe-paper')
    const host = measurementRef.current
    if (!source || !host || !enabled) return
    const measure = async () => {
      try {
        await document.fonts?.ready
        if (cancelled) return
        await Promise.all(
          [...source.querySelectorAll('img')].map((image) =>
            image.decode().catch(() => undefined),
          ),
        )
        if (cancelled) return
        const pages = paginateRecipeElement(source, host, {
          duplex,
        })
        if (!cancelled) setResult({ key, pages, error: '' })
      } catch (error) {
        host.replaceChildren()
        if (!cancelled)
          setResult({
            key,
            pages: [],
            error:
              error instanceof Error
                ? error.message
                : 'Не удалось измерить страницы',
          })
      }
    }
    // jsdom has no layout engine. Geometry is covered by the browser regression.
    if (!source.getBoundingClientRect().width) return
    const timer = window.setTimeout(() => void measure(), 90)
    return () => {
      window.clearTimeout(timer)
      cancelled = true
    }
  }, [key, enabled, duplex])
  return {
    sourceRef,
    measurementRef,
    pages: result.key === key ? result.pages : [],
    error: result.key === key ? result.error : '',
    ready: result.key === key,
  }
}
