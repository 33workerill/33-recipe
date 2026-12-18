import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { build } from 'vite'

// A file:// launch cannot load external ES modules. Compile the same React
// entry as one inline module, without touching the assets of the web build.
const { output } = await build({
  configFile: false,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': resolve('src') } },
  build: {
    write: false,
    cssCodeSplit: false,
    rolldownOptions: {
      input: resolve('src/main.tsx'),
      output: { codeSplitting: false },
    },
  },
})
const scripts = output.filter((file) => file.type === 'chunk')
const styles = output.filter((file) => file.fileName.endsWith('.css'))
if (scripts.length !== 1 || styles.length !== 1 || output.length !== 2)
  throw new Error('Unexpected external assets in the portable build')

const index = await readFile('index.html', 'utf8')
const script = scripts[0].code.replace(/<\/script/gi, '<\\/script')
const html = index
  .replace('</head>', () => `<style>${styles[0].source}</style></head>`)
  .replace(
    '<script type="module" src="/src/main.tsx"></script>',
    () => `<script type="module">${script}</script>`,
  )
if (!html.includes(script)) throw new Error('Missing application entry')

await mkdir('portable', { recursive: true })
await writeFile('portable/33-RECIPE.html', html)
console.log('portable/33-RECIPE.html')
