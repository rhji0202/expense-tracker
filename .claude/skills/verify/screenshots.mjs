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

async function capture(name, { width = 390, colorScheme = 'light', edit = false, badBackup = false, budget = '', budgetForm = false, update = false } = {}) {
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
  if (update) {
    // 앱이 확인하려고 받는 페이지만 새 버전처럼 바꾼다.
    await page.route('**/expense-tracker/', async (route) => {
      if (route.request().resourceType() !== 'fetch') return route.continue()
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()).replace(/index-[^"]+\.js/, 'index-new.js') })
    })
  }
  await page.goto('http://localhost:4174/expense-tracker/')
  for (const [category, amount, date, memo] of samples) {
    await page.getByLabel('금액').fill(amount)
    await page.getByRole('radio', { name: category, exact: true }).check()
    await page.getByLabel('날짜').fill(date)
    await page.getByLabel('메모').fill(memo)
    await page.getByRole('button', { name: '저장' }).click()
  }
  if (budget) {
    await page.getByRole('button', { name: '예산 정하기' }).click()
    await page.getByLabel('한 달 예산').fill(budget)
    await page.getByRole('button', { name: '예산 저장' }).click()
  }
  if (budgetForm) await page.getByRole('button', { name: '예산 바꾸기' }).click()
  if (edit) await page.getByRole('button', { name: '고치기' }).first().click()
  if (badBackup) {
    const file = { name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('?') }
    await page.getByLabel('백업 파일').setInputFiles(file)
    await page.getByRole('alert').waitFor()
  }
  if (update) await page.getByText('새 버전이 있어요.').waitFor()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  if (overflow > 0) problems.push(`${name}: 가로로 ${overflow}px 넘침`)
  // 아래에 떠 있는 알림은 전체 페이지로 찍으면 중간에 걸려 보인다.
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: !update })
  await page.close()
}

try {
  await capture('light', { budget: '500000' })
  await capture('edit', { edit: true })
  await capture('dark', { colorScheme: 'dark', budget: '70000' })
  await capture('narrow', { width: 320, budget: '999999999' })
  await capture('budget-form', { width: 320, budget: '500000', budgetForm: true })
  await capture('backup-error', { width: 320, badBackup: true })
  await capture('update', { width: 320, update: true })
} finally {
  await browser.close()
  await server.close()
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`화면 7장을 ${out}에 저장했어요. 콘솔 오류와 가로 넘침은 없어요.`)
