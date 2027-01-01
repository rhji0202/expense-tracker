import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // GitHub Pages는 저장소 이름 아래 경로로 앱을 제공한다.
  base: '/expense-tracker/',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts'] },
})
