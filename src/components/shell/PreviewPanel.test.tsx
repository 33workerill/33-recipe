import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RecipeRenderer } from '@/features/recipes/presentation/RecipeRenderer'
import { EditorWorkspace } from '@/components/shell/EditorWorkspace'
import { createDemoRecipe } from '@/features/recipes/data/development-recipe'
import { DEFAULT_PRESENTATION } from '@/features/recipes/presentation'

describe('recipe source and presentation settings', () => {
  it('provides semantic measurable blocks for all content on physical paper without service branding', () => {
    const { container } = render(
      <RecipeRenderer
        recipe={createDemoRecipe()}
        imageUrls={{}}
        presentation={{ ...DEFAULT_PRESENTATION, formatId: 'a4' }}
      />,
    )
    const page = container.querySelector('.recipe-paper')!
    expect(page.getAttribute('style')).toContain('--page-width: 210mm')
    expect(page.getAttribute('style')).toContain('--page-height: 297mm')
    expect(page).not.toHaveTextContent('33 RECIPE')
    expect(
      page.querySelectorAll('li[data-layout-unit="ingredients"]'),
    ).toHaveLength(9)
    expect(page.querySelectorAll('[data-layout-unit="method"]')).toHaveLength(6)
    expect(page).toHaveTextContent('Пищевая ценность')
    expect(page).toHaveTextContent('на порцию')
    expect(page).toHaveTextContent('28 г белков')
    expect(page).toHaveTextContent('Совет')
    expect(page).toHaveTextContent('Заметки')
  })
  it('keeps a photo-only step, its number and the selected cover order', () => {
    const recipe = createDemoRecipe()
    recipe.steps = [
      {
        ...recipe.steps[0],
        title: '',
        instruction: '',
        durationMinutes: undefined,
        assetIds: ['photo'],
      },
    ]
    recipe.assets = [
      {
        id: 'cover',
        filename: 'cover.png',
        altText: 'Обложка',
        width: 100,
        height: 100,
        mimeType: 'image/png',
        role: 'cover',
      },
    ]
    const { container } = render(
      <RecipeRenderer
        recipe={recipe}
        imageUrls={{ cover: 'blob:cover', photo: 'blob:step' }}
        presentation={{ ...DEFAULT_PRESENTATION, imageFirst: false }}
      />,
    )
    expect(
      container.querySelector('.recipe-facts + .recipe-cover'),
    ).toBeInTheDocument()
    expect(container.querySelector('.recipe-step-image')).toBeInTheDocument()
    expect(container.querySelector('.recipe-step-number')).toHaveTextContent(
      '01',
    )
  })
  it('places presentation controls in editor section 06', () => {
    const changes: string[] = []
    render(
      <EditorWorkspace
        recipe={createDemoRecipe()}
        status="saved"
        error={null}
        onChange={() => undefined}
        onSave={() => undefined}
        onCreate={() => undefined}
        imageUrls={{}}
        onAddImage={async () => undefined}
        onRemoveImage={async () => undefined}
        onRemoveStep={async () => undefined}
        onAltChange={() => undefined}
        onReorderImage={() => undefined}
        presentation={DEFAULT_PRESENTATION}
        onPresentationChange={(next) => changes.push(next.formatId)}
      />,
    )
    fireEvent.click(screen.getByText('Оформление'))
    fireEvent.change(screen.getByLabelText('Формат'), {
      target: { value: 'a4-duplex' },
    })
    expect(changes).toEqual(['a4-duplex'])
  })
})
