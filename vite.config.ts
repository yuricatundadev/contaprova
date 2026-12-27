import react from '@vitejs/plugin-react'
import { build, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Gera /sw.js com a lista de arquivos da versão, para o app abrir sem internet. */
function serviceWorker(): Plugin {
  let assets: string[] = []
  return {
    name: 'contaprova-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      assets = Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => `/${f}`)
      assets.push('/manifest.webmanifest', '/icone-192.png')
    },
    async closeBundle() {
      await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        define: { __ASSETS__: JSON.stringify(assets), __VERSION__: JSON.stringify(Date.now().toString(36)) },
        build: { emptyOutDir: false, lib: { entry: 'src/sw.ts', formats: ['iife'], name: 'sw', fileName: () => 'sw.js' } },
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  test: { environment: 'jsdom', globals: true, include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test/setup.ts'] },
})
