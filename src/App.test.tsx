import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '@/App'
import { RecipeRepository } from '@/features/recipes/data/repository'
import { DEMO_RECIPE_ID } from '@/features/recipes/data/development-recipe'
import { STARTER_RECIPE_IDS } from '@/features/recipes/data/starter-recipes'
import { ThemeProvider } from '@/theme/theme-provider'
import { createEmptyRecipe } from '@/features/recipes/model'

function renderShell() {
  return render(
    <ThemeProvider>
      <App />
    </ThemeProvider>,
  )
}

describe('Recipe workspace', () => {
  beforeEach(() => {
    window.localStorage.clear()
    globalThis.indexedDB = new IDBFactory()
  })

  it('imports a recipe into the library and protects the existing ID', async () => {
    renderShell()
    const recipe = { ...createEmptyRecipe(), title: 'Импортированный рецепт' }
    const importJson = (value: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'AI Import' }))
      fireEvent.change(screen.getByLabelText('JSON рецепта'), {
        target: { value },
      })
      fireEvent.click(
        screen.getByRole('button', { name: 'Импортировать рецепт' }),
      )
    }
    importJson(JSON.stringify(recipe))
    expect(await screen.findByLabelText('Название')).toHaveValue(recipe.title)
    importJson(JSON.stringify({ ...recipe, title: 'Заменённый рецепт' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'с таким ID уже есть',
    )
    const stored = await new RecipeRepository().list()
    expect(stored.map(({ recipe }) => recipe.title)).toEqual([
      'Импортированный рецепт',
    ])
  })

  it('creates an empty draft, autosaves edits, and reopens it after remount', async () => {
    const view = renderShell()
    const editor = screen.getByRole('main', { name: 'Редактор рецепта' })
    expect(
      within(editor).getByText('Здесь начнётся ваш рецепт'),
    ).toBeInTheDocument()
    fireEvent.click(
      within(editor).getByRole('button', { name: 'Новый рецепт' }),
    )
    const title = await screen.findByRole('textbox', { name: 'Название' })
    fireEvent.change(title, { target: { value: 'Пицца' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Описание' }), {
      target: { value: 'Домашняя' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Категория' }), {
      target: { value: 'Ужин' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Теги' }), {
      target: { value: 'семейный' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))
    await waitFor(
      () => expect(screen.getByRole('status')).toHaveTextContent('Сохранено'),
      { timeout: 3000 },
    )
    fireEvent.click(
      within(
        screen.getByRole('navigation', { name: 'Основная навигация' }),
      ).getByRole('button', { name: 'Мои рецепты' }),
    )
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Пицца')).toBeInTheDocument()
    view.unmount()

    renderShell()
    fireEvent.click(
      within(
        screen.getByRole('navigation', { name: 'Основная навигация' }),
      ).getByRole('button', { name: 'Мои рецепты' }),
    )
    expect(await screen.findByText('Пицца')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Открыть' }))
    expect(
      await screen.findByRole('textbox', { name: 'Название' }),
    ).toHaveValue('Пицца')
    expect(screen.getByRole('textbox', { name: 'Описание' })).toHaveValue(
      'Домашняя',
    )
    expect(screen.getByRole('textbox', { name: 'Категория' })).toHaveValue(
      'Ужин',
    )
    expect(screen.getByText('семейный')).toBeInTheDocument()
  })

  it('opens the demo from the start screen and reuses it from the library', async () => {
    renderShell()
    const navigation = screen.getByRole('navigation', {
      name: 'Основная навигация',
    })
    fireEvent.click(
      within(screen.getByRole('main')).getByRole('button', {
        name: 'Добавить тестовый рецепт',
      }),
    )
    expect(
      await screen.findByRole('textbox', { name: 'Название' }),
    ).toHaveValue('Пицца Маргарита — ТЕСТ')

    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Мои рецепты' }),
    )
    await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' })
    expect(await screen.findByRole('article')).toHaveTextContent(
      'Пицца Маргарита — ТЕСТ',
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Добавить тестовый рецепт' }),
    )
    expect(
      await screen.findByRole('textbox', { name: 'Название' }),
    ).toHaveValue('Пицца Маргарита — ТЕСТ')

    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Мои рецепты' }),
    )
    await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' })
    const demoRecords = (await new RecipeRepository().list()).filter(
      ({ recipe }) => recipe.id === DEMO_RECIPE_ID,
    )
    expect(demoRecords).toHaveLength(1)
  })

  it('adds twelve starter recipes once and opens one in the editor', async () => {
    renderShell()
    const navigation = screen.getByRole('navigation', {
      name: 'Основная навигация',
    })
    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Мои рецепты' }),
    )
    await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' })
    fireEvent.click(
      screen.getByRole('button', { name: 'Добавить 12 рецептов' }),
    )
    await waitFor(async () => {
      expect((await new RecipeRepository().list()).length).toBe(12)
    })
    expect(
      await screen.findByText('Омлет с помидорами и зеленью'),
    ).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Добавить 12 рецептов' }),
    )
    await waitFor(async () => {
      const records = await new RecipeRepository().list()
      expect(records).toHaveLength(12)
      expect(new Set(records.map(({ recipe }) => recipe.id))).toEqual(
        new Set(STARTER_RECIPE_IDS),
      )
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Открыть' })[0])
    expect(
      await screen.findByRole('textbox', { name: 'Название' }),
    ).not.toHaveValue('')
  })

  it('keeps editing, live preview and presentation mounted together', async () => {
    renderShell()
    fireEvent.click(
      screen.getByRole('button', { name: 'Добавить тестовый рецепт' }),
    )
    const title = await screen.findByLabelText('Название')
    const panel = screen.getByRole('complementary', { name: 'Оформление' })
    expect(
      screen.queryByRole('button', { name: 'Предпросмотр' }),
    ).not.toBeInTheDocument()
    fireEvent.change(title, { target: { value: 'Новая пицца' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Vintage' }))
    fireEvent.change(within(panel).getByLabelText('Формат'), {
      target: { value: 'a5-duplex' },
    })
    expect(screen.getByLabelText('Название')).toBe(title)
    expect(title).toHaveValue('Новая пицца')
    expect(
      screen.getByRole('complementary', { name: 'Предпросмотр рецепта' }),
    ).toHaveTextContent('A5 Duplex')
    expect(within(panel).getByLabelText('Стиль')).toHaveValue('vintage')
    fireEvent.change(screen.getByLabelText('Перейти к разделу'), {
      target: { value: 'steps' },
    })
    expect(screen.getAllByLabelText('Инструкция')).toHaveLength(6)
    expect(screen.getByLabelText('Название')).toBe(title)
    expect(screen.getByLabelText('Формат')).toHaveValue('a5-duplex')
  })

  it('edits groups, fractional amounts, steps and draft status', async () => {
    renderShell()
    fireEvent.click(
      within(screen.getByRole('main', { name: 'Редактор рецепта' })).getByRole(
        'button',
        { name: 'Новый рецепт' },
      ),
    )
    await screen.findByRole('textbox', { name: 'Название' })
    expect(screen.getByLabelText('Печатный макет')).toHaveValue('cut')
    expect(screen.getByLabelText('Формат')).toHaveValue('a4-cut')
    expect(
      screen.getByRole('button', { name: "Chef's Sheet" }),
    ).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Ингредиенты/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))
    fireEvent.click(screen.getByRole('button', { name: 'Добавить ингредиент' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Продукт 1' }), {
      target: { value: 'Мука' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Количество' }), {
      target: { value: '2,25' },
    })
    expect(screen.getByRole('textbox', { name: 'Количество' })).toHaveValue(
      '2,25',
    )
    fireEvent.click(screen.getByRole('button', { name: /Приготовление/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Добавить шаг' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Инструкция' }), {
      target: { value: 'Смешайте\nи выпекайте.' },
    })
    const temperature = screen.getByRole('textbox', { name: 'Температура, °C' })
    fireEvent.change(temperature, { target: { value: '−18,5' } })
    expect(temperature).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText('Черновик')).toBeInTheDocument()
    await waitFor(
      () => expect(screen.getByRole('status')).toHaveTextContent('Сохранено'),
      { timeout: 3000 },
    )
    expect(screen.getByRole('button', { name: 'Экспорт' })).toBeDisabled()
    const [saved] = await new RecipeRepository().list()
    expect(saved.recipe.steps[0].temperatureCelsius).toBe(-18.5)
  })

  it('supports library search and keeps mobile navigation accessible', async () => {
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Открыть меню' }))
    const dialog = screen.getByRole('dialog', { name: 'Навигация 33 RECIPE' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Мои рецепты' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(/Создайте первый черновик/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('textbox', { name: 'Поиск по названию' }),
    ).toBeInTheDocument()
  })

  it('persists ordered groups, fractional and absent amounts, and three steps', async () => {
    renderShell()
    fireEvent.click(
      within(screen.getByRole('main', { name: 'Редактор рецепта' })).getByRole(
        'button',
        { name: 'Новый рецепт' },
      ),
    )
    fireEvent.change(await screen.findByRole('textbox', { name: 'Название' }), {
      target: { value: 'Пицца тестовая' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Ингредиенты/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }))
    const groups = screen.getAllByRole('region', {
      name: /Группа ингредиентов/,
    })
    fireEvent.change(
      within(groups[0]).getByRole('textbox', { name: 'Название группы 1' }),
      { target: { value: 'Тесто' } },
    )
    fireEvent.change(
      within(groups[1]).getByRole('textbox', { name: 'Название группы 2' }),
      { target: { value: 'Начинка' } },
    )
    for (const group of groups) {
      fireEvent.click(
        within(group).getByRole('button', { name: 'Добавить ингредиент' }),
      )
      fireEvent.click(
        within(group).getByRole('button', { name: 'Добавить ингредиент' }),
      )
    }
    const first = screen.getAllByRole('region', {
      name: /Группа ингредиентов/,
    })[0]
    fireEvent.change(
      within(first).getByRole('textbox', { name: 'Продукт 1' }),
      { target: { value: 'Мука' } },
    )
    fireEvent.change(
      within(first).getAllByRole('textbox', { name: 'Количество' })[0],
      { target: { value: '2,25' } },
    )
    fireEvent.change(
      within(first).getByRole('textbox', { name: 'Продукт 2' }),
      { target: { value: 'Соль' } },
    )
    fireEvent.click(
      within(first).getByRole('button', { name: 'Ингредиент 2 вверх' }),
    )
    fireEvent.click(
      within(first).getByRole('button', { name: 'Группу 1 вниз' }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Приготовление/ }))
    for (let i = 0; i < 3; i += 1)
      fireEvent.click(screen.getByRole('button', { name: 'Добавить шаг' }))
    screen
      .getAllByRole('textbox', { name: 'Инструкция' })
      .forEach((field, index) =>
        fireEvent.change(field, { target: { value: `Шаг ${index + 1}` } }),
      )
    fireEvent.click(screen.getByRole('button', { name: 'Шаг 3 вверх' }))
    await waitFor(
      () => expect(screen.getByRole('status')).toHaveTextContent('Сохранено'),
      { timeout: 3000 },
    )
    const saved = (await new RecipeRepository(globalThis.indexedDB).list())[0]
      .recipe
    expect(saved.ingredientGroups.map((group) => group.title)).toEqual([
      'Начинка',
      'Тесто',
    ])
    expect(
      saved.ingredientGroups[1].ingredients.map(
        (ingredient) => ingredient.name,
      ),
    ).toEqual(['Соль', 'Мука'])
    expect(saved.ingredientGroups[1].ingredients[1].amount).toBe(2.25)
    expect(saved.ingredientGroups[1].ingredients[0]).not.toHaveProperty(
      'amount',
    )
    expect(saved.steps.map((step) => step.instruction)).toEqual([
      'Шаг 1',
      'Шаг 3',
      'Шаг 2',
    ])
    expect(new Set(saved.steps.map((step) => step.id)).size).toBe(3)
  })
})
