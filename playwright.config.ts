import { defineConfig, devices } from '@playwright/test';

// Klikcontrole tegen de gebouwde app (vite preview). Draait in de CI-job `verify`,
// niet in `npm test`: de bestanden heten *.e2e.ts en vallen buiten Vitests patroon.
const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    launchOptions: process.env.AUDIT_CHROME ? { executablePath: process.env.AUDIT_CHROME, chromiumSandbox: true } : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
