import { useRef, useState } from 'react'
import { AppSidebar, MobileNavigation } from '@/components/shell/AppSidebar'
import { EditorWorkspace } from '@/components/shell/EditorWorkspace'
import { PreviewPanel } from '@/components/shell/PreviewPanel'
import { WorkspacePage } from '@/components/shell/WorkspacePage'
import type { WorkspaceSection } from '@/components/shell/navigation'
import { PresentationSettings } from '@/components/shell/PresentationSettings'
import { NumericValidityContext } from '@/components/shell/numeric-validity-context'
import { useRecipeWorkspace } from '@/features/recipes/data/use-recipe-workspace'
import { useRecipePresentation } from '@/features/recipes/presentation'

function App() {
  const [section, setSection] = useState<WorkspaceSection>('editor')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)
  const [focusTarget, setFocusTarget] = useState<{ id: string } | null>(null)
  const workspace = useRecipeWorkspace()
  const [presentation, setPresentation] = useRecipePresentation(
    workspace.current?.recipe.id,
  )

  // Opening a recipe can finish after another navigation (e.g. while the
  // library is refreshing). Only the most recent action may switch panels.
  const navigation = useRef(0)
  const switchAfter = (
    operation: Promise<void>,
    next: WorkspaceSection = 'editor',
  ) => {
    const request = ++navigation.current
    void operation
      .then(() => {
        if (request !== navigation.current) return
        setSection(next)
        setFocusTarget(null)
      })
      .catch(workspace.reportError)
  }

  const navigate = (next: WorkspaceSection) =>
    switchAfter(workspace.prepareSwitch(), next)
  const create = () => switchAfter(workspace.create())
  const open = (id: string) => switchAfter(workspace.open(id))
  const duplicate = (id: string) => switchAfter(workspace.duplicate(id))
  const addDemoRecipe = () => switchAfter(workspace.addDemoRecipe())
  const addStarterRecipes = () =>
    switchAfter(workspace.addStarterRecipes(), 'recipes')

  return (
    <div className="flex min-h-svh min-w-0 bg-background text-foreground">
      <AppSidebar
        active={section}
        collapsed={sidebarCollapsed}
        onCollapse={() => setSidebarCollapsed((current) => !current)}
        onNavigate={navigate}
        onCreate={create}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNavigation
          active={section}
          onNavigate={navigate}
          onCreate={create}
        />

        {workspace.error && section !== 'editor' && (
          <div
            role="alert"
            className="border-b border-destructive/40 bg-destructive/5 px-5 py-3 text-sm text-destructive"
          >
            {workspace.error}
          </div>
        )}

        {section === 'editor' ? (
          <div className={workspace.current ? 'studio-shell' : ''}>
            <div
              className={workspace.current ? 'recipe-studio' : ''}
              key={workspace.current?.recipe.id}
            >
              <NumericValidityContext.Provider
                value={workspace.setInputValidity}
              >
                <EditorWorkspace
                  key={workspace.current?.recipe.id ?? 'empty'}
                  recipe={workspace.current?.recipe ?? null}
                  status={workspace.status}
                  error={workspace.error}
                  onChange={workspace.edit}
                  onSave={() => {
                    void workspace.flush().catch(() => undefined)
                  }}
                  onCreate={create}
                  onImportRecipe={async (recipe) => {
                    await workspace.importRecipe(recipe)
                    setFocusTarget(null)
                  }}
                  onAddDemo={addDemoRecipe}
                  imageUrls={workspace.imageUrls}
                  onAddImage={workspace.saveImage}
                  onRemoveImage={workspace.removeImage}
                  onRemoveStep={workspace.removeStep}
                  onAltChange={workspace.updateImageAlt}
                  onReorderImage={(id, offset) =>
                    workspace.edit((recipe) => {
                      const gallery = recipe.assets.filter(
                        (asset) => asset.role === 'gallery',
                      )
                      const galleryIndex = gallery.findIndex(
                        (asset) => asset.id === id,
                      )
                      const target = galleryIndex + offset
                      if (
                        galleryIndex < 0 ||
                        target < 0 ||
                        target >= gallery.length
                      )
                        return
                      const from = recipe.assets.findIndex(
                        (asset) => asset.id === gallery[galleryIndex].id,
                      )
                      const to = recipe.assets.findIndex(
                        (asset) => asset.id === gallery[target].id,
                      )
                      const [asset] = recipe.assets.splice(from, 1)
                      recipe.assets.splice(to, 0, asset)
                    })
                  }
                  onFocusTarget={(id) => setFocusTarget({ id })}
                />
              </NumericValidityContext.Provider>
              {workspace.current && (
                <>
                  <PreviewPanel
                    key={JSON.stringify([
                      workspace.current?.recipe.id,
                      presentation.formatId,
                      presentation.orientation,
                    ])}
                    recipe={workspace.current?.recipe ?? null}
                    imageUrls={workspace.imageUrls}
                    presentation={presentation}
                    focusTarget={focusTarget}
                    onPresentationChange={setPresentation}
                  />
                  <PresentationSettings
                    presentation={presentation}
                    onChange={setPresentation}
                  />
                </>
              )}
            </div>
          </div>
        ) : (
          <WorkspacePage
            section={section}
            recipes={workspace.recipes}
            recentIds={workspace.recentIds}
            loading={workspace.loading}
            onCreate={create}
            onAddDemo={addDemoRecipe}
            onAddStarters={addStarterRecipes}
            onOpen={open}
            onDuplicate={duplicate}
            onDelete={(item) => {
              void workspace.remove(item).catch(workspace.reportError)
            }}
            onExport={workspace.exportBackup}
            onImport={workspace.importBackup}
          />
        )}
      </div>
    </div>
  )
}

export default App
