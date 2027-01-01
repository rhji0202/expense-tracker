// 사용법: npm run build 뒤에 node .claude/skills/verify/screenshots.mjs <저장할 폴더>
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const out = process.argv[2] ?? '/tmp/evidence'
mkdirSync(out, { recursive: true })

const server = await preview({ preview: { port: 4174, strictPort: true } })
const browser = await chromium.launch()
const problems = []

const samples = [
  ['식비', '12000', '2027-01-15', '점심 김치찌개'],
  ['카페·간식', '4500', '2027-01-15', '라테'],
  ['교통', '1500', '2027-01-14', ''],
  ['주거·통신', '55000', '2027-01-10', '휴대폰 요금'],
]

async function capture(name, { width = 390, colorScheme = 'light', edit = false, badBackup = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    deviceScaleFactor: 2,
    colorScheme,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  })
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`))
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`))
  await page.clock.setFixedTime(new Date('2027-01-15T12:30:00+09:00'))
  await page.goto('http://localhost:4174/expense-tracker/')
  for (const [category, amount, date, memo] of samples) {
    await page.getByLabel('금액').fill(amount)
    await page.getByRole('radio', { name: category, exact: true }).check()
    await page.getByLabel('날짜').fill(date)
    await page.getByLabel('메모').fill(memo)
    await page.getByRole('button', { name: '저장' }).click()
  }
  if (edit) await page.getByRole('button', { name: '고치기' }).first().click()
  if (badBackup) {
    const file = { name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('?') }
    await page.getByLabel('백업 파일').setInputFiles(file)
    await page.getByRole('alert').waitFor()
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  if (overflow > 0) problems.push(`${name}: 가로로 ${overflow}px 넘침`)
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true })
  await page.close()
}

try {
  await capture('light')
  await capture('edit', { edit: true })
  await capture('dark', { colorScheme: 'dark' })
  await capture('narrow', { width: 320 })
  await capture('backup-error', { width: 320, badBackup: true })
} finally {
  await browser.close()
  await server.close()
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`화면 5장을 ${out}에 저장했어요. 콘솔 오류와 가로 넘침은 없어요.`)
