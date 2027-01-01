import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-15T08:00:00+09:00'))
  await page.goto('./')
})

const budget = (page: Page) => page.getByTestId('budget')
const budgetForm = (page: Page) => page.getByRole('form', { name: '예산 정하기' })
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key)
const EXPENSES = 'expense-tracker'
const BUDGETS = 'expense-tracker-budget'

async function spend(page: Page, amount: string, date = '2027-01-15') {
  const form = page.getByRole('form', { name: '지출 입력' })
  await form.getByLabel('금액').fill(amount)
  await form.getByRole('radio', { name: '식비' }).check()
  await form.getByLabel('날짜').fill(date)
  await form.getByRole('button', { name: '저장' }).click()
}

async function setBudget(page: Page, amount: string) {
  await page.getByRole('button', { name: /예산 (정하기|바꾸기)/ }).click()
  await budgetForm(page).getByLabel(/한 달 예산/).fill(amount)
  await budgetForm(page).getByRole('button', { name: '예산 저장' }).click()
}

test('남은 금액이 예산에서 그 달 총합을 뺀 값과 같고, 넘으면 넘은 금액을 보여 준다', async ({ page }) => {
  await spend(page, '73000')
  const before = await stored(page, EXPENSES)
  await setBudget(page, '500,000')
  await expect(budget(page)).toHaveText('427,000원 남았어요예산 500,000원')
  await expect(page.getByRole('status')).toHaveText('2027년 1월부터 한 달 예산은 500,000원이에요.')
  expect(await stored(page, EXPENSES)).toBe(before)

  await spend(page, '427000')
  await expect(budget(page)).toContainText('0원 남았어요')
  await spend(page, '1000')
  await expect(budget(page)).toContainText('1,000원 더 썼어요')
  await page.reload()
  await expect(budget(page)).toContainText('1,000원 더 썼어요')
})

test('다음 달로 이어지고, 바꾸거나 없애면 그 달부터 적용된다', async ({ page }) => {
  const next = page.getByRole('button', { name: '다음 달' })
  const previous = page.getByRole('button', { name: '이전 달' })
  await setBudget(page, '500000')
  await next.click()
  await expect(budget(page)).toContainText('예산 500,000원')
  await setBudget(page, '600000')
  await next.click()
  await expect(budget(page)).toContainText('예산 600,000원')
  await page.getByRole('button', { name: '예산 바꾸기' }).click()
  await budgetForm(page).getByRole('button', { name: '예산 없애기' }).click()
  await expect(budget(page)).toHaveCount(0)
  await previous.click()
  await expect(budget(page)).toContainText('예산 600,000원')
  await previous.click()
  await expect(budget(page)).toContainText('예산 500,000원')
  await previous.click()
  await expect(page.getByRole('button', { name: '예산 정하기' })).toBeVisible()
})

test('잘못된 금액은 알리고, 달을 옮겨도 적던 예산과 적용할 달이 그대로다', async ({ page }) => {
  await setBudget(page, '0')
  await expect(page.getByRole('alert')).toContainText('1원부터')
  expect(await stored(page, BUDGETS)).toBeNull()

  const input = budgetForm(page).getByLabel('2027년 1월부터 한 달 예산')
  await input.fill('300000')
  await spend(page, '1000', '2026-12-31')
  await expect(page.getByLabel('볼 달')).toHaveValue('2026-12')
  await expect(input).toHaveValue('300000')
  await budgetForm(page).getByRole('button', { name: '예산 저장' }).click()
  await expect(budget(page)).toHaveCount(0)
  await page.getByRole('button', { name: '다음 달' }).click()
  await expect(budget(page)).toContainText('예산 300,000원')
})

test('저장하지 못하면 적던 예산을 남기고, 읽을 수 없는 예산은 덮어쓰지 않는다', async ({ page }) => {
  await page.evaluate((k) => localStorage.setItem(k, '{깨진 예산'), BUDGETS)
  await page.reload()
  await setBudget(page, '500000')
  await expect(page.getByRole('alert')).toContainText('예산을 읽지 못했어요')
  await expect(budgetForm(page).getByLabel(/한 달 예산/)).toHaveValue('500000')
  expect(await stored(page, BUDGETS)).toBe('{깨진 예산')
  // 지출은 계속 적고 백업할 수 있다.
  await spend(page, '1000')
  await expect(page.getByTestId('total')).toHaveText('1,000원')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '파일로 백업' }).click()
  await downloading
  await expect(page.getByRole('status')).toHaveText('기록 1건을 백업 파일로 내려받아요.')
})

test('백업한 예산을 되살리고, 이미 정한 예산은 바꾸지 않는다', async ({ page }) => {
  await spend(page, '73000')
  await setBudget(page, '500000')
  const all = async () =>
    [await stored(page, EXPENSES), await stored(page, BUDGETS)].map((text) => JSON.parse(text!))
  const before = await all()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '파일로 백업' }).click()
  const buffer = await readFile(await (await downloading).path())
  const file = { name: '백업.json', mimeType: 'application/json', buffer }
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  page.once('dialog', (d) => d.accept())
  await page.getByLabel('백업 파일').setInputFiles(file)
  await expect(page.getByRole('status')).toHaveText('기록 1건과 예산을 되살렸어요.')
  await expect(budget(page)).toContainText('427,000원 남았어요')
  expect(await all()).toEqual(before)

  await setBudget(page, '900000')
  await page.getByLabel('백업 파일').setInputFiles(file)
  await expect(page.getByRole('status')).toHaveText('백업 파일의 기록이 이미 모두 있어요.')
  await expect(budget(page)).toContainText('예산 900,000원')
})

test('예산이 생기기 전에 만든 백업 파일도 불러오고 지금 예산은 그대로다', async ({ page }) => {
  await setBudget(page, '500000')
  const expense = { id: 'a', amount: 1000, date: '2027-01-01', category: 'etc', memo: '', createdAt: 1 }
  const buffer = Buffer.from(JSON.stringify({ version: 1, expenses: [expense] }))
  page.once('dialog', (d) => d.accept())
  await page.getByLabel('백업 파일').setInputFiles({ name: '옛 백업.json', mimeType: 'application/json', buffer })
  await expect(page.getByRole('status')).toHaveText('기록 1건을 되살렸어요.')
  await expect(budget(page)).toContainText('499,000원 남았어요')
})

test('적던 예산이 있으면 새로고침하기 전에 묻는다', async ({ page }) => {
  await page.route('**/expense-tracker/', async (route) => {
    if (route.request().resourceType() !== 'fetch') return route.continue()
    const response = await route.fetch()
    const body = (await response.text()).replace(/index-[^"]+\.js/, 'index-new.js')
    await route.fulfill({ response, body })
  })
  await page.reload()
  await page.getByRole('button', { name: '예산 정하기' }).click()
  await budgetForm(page).getByLabel(/한 달 예산/).fill('300000')
  const asked = page.waitForEvent('dialog')
  const clicked = page.getByRole('button', { name: '새로고침' }).click()
  const dialog = await asked
  expect(dialog.message()).toContain('저장하지 않은 내용이 사라져요')
  await dialog.dismiss()
  await clicked
  await expect(budgetForm(page).getByLabel(/한 달 예산/)).toHaveValue('300000')
})
