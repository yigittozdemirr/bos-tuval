import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  snapshotPathTemplate: 'e2e/goruntu/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  use: { baseURL: 'http://localhost:8031', channel: 'msedge', viewport: { width: 1280, height: 800 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: 'light', reducedMotion: 'reduce' },
  // Anahtar boş: e2e testleri gerçek LLM'e hiç gitmez.
  webServer: { command: 'node scripts/sunucu.js', url: 'http://localhost:8031', env: { PORT: '8031', GEMINI_API_KEY: '' }, reuseExistingServer: false },
})
