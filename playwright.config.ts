import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:4173/expense-tracker/'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: url, locale: 'ko-KR', timezoneId: 'Asia/Seoul' },
  projects: [{ name: 'mobile-chrome', use: { ...devices['Pixel 7'] } }],
  // 배포본과 같은 빌드 결과를 확인한다. 먼저 npm run build가 필요하다.
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url,
    reuseExistingServer: false,
  },
})
