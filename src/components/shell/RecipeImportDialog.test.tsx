import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RecipeImportDialog } from './RecipeImportDialog'
import { createEmptyRecipe } from '@/features/recipes/model'

function openDialog() {
  const onImport = vi.fn(async () => {})
  render(<RecipeImportDialog onImport={onImport} />)
  fireEvent.click(screen.getByRole('button', { name: 'AI Import' }))
  return {
    onImport,
    input: screen.getByLabelText('JSON рецепта'),
    submit: screen.getByRole('button', { name: 'Импортировать рецепт' }),
  }
}

describe('AI Import dialog', () => {
  it('lets the user copy manually when clipboard access is unavailable', async () => {
    openDialog()
    fireEvent.change(screen.getByLabelText('Исходный текст рецепта'), {
      target: { value: 'Flour: 1 ½ cups\nMix without kneading.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Скопировать промпт' }))
    const prompt = await screen.findByLabelText<HTMLTextAreaElement>(
      'Выдели и скопируй промпт вручную',
    )
    expect(prompt.value).toContain(
      JSON.stringify({ source: 'Flour: 1 ½ cups\nMix without kneading.' }),
    )
  })

  it('reports invalid paths before importing and clears the error after correction', async () => {
    const { onImport, input, submit } = openDialog()
    const recipe = { ...createEmptyRecipe(), title: 'Құрт' }
    fireEvent.change(input, {
      target: { value: JSON.stringify({ ...recipe, steps: 'invalid' }) },
    })
    fireEvent.click(submit)
    expect(screen.getByRole('alert')).toHaveTextContent('steps')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(onImport).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: JSON.stringify(recipe) } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(submit)
    await waitFor(() =>
      expect(onImport).toHaveBeenCalledExactlyOnceWith(recipe),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('reads and validates a JSON file before writing the recipe', async () => {
    const { onImport, input, submit } = openDialog()
    const recipe = { ...createEmptyRecipe(), title: 'Пирог' }
    const json = JSON.stringify(recipe)
    const file = new File([json], 'recipe.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: async () => json })
    const fileInput = screen
      .getByRole('dialog')
      .querySelector('input[type=file]')!
    fireEvent.change(fileInput, { target: { files: [file] } })
    expect(
      await screen.findByText('Готов к импорту · Пирог'),
    ).toBeInTheDocument()
    expect(input).toHaveValue(json)
    expect(onImport).not.toHaveBeenCalled()
    fireEvent.click(submit)
    await waitFor(() =>
      expect(onImport).toHaveBeenCalledExactlyOnceWith(recipe),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
