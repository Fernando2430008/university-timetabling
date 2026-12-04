import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const require = createRequire(import.meta.url)
function mountSolver({ middlewares }) {
  middlewares.use(require('../server/server.js'))
}

export default defineConfig({
  plugins: [react(), {
    name: 'timetable-solver',
    configureServer: mountSolver,
    configurePreviewServer: mountSolver,
  }],
  server: { fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } },
})
