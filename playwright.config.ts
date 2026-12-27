import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, locale: 'pt-BR', timezoneId: 'America/Bahia' },
  webServer: [
    { command: 'node scripts/serve-dist.mjs', url: 'http://localhost:4173', reuseExistingServer: true },
    { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
  ],
})
