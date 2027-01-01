import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  // 한국 시각 1월 15일 오전 8시. UTC로는 아직 14일이다.
  await page.clock.setFixedTime(new Date('2027-01-15T08:00:00+09:00'))
  await page.goto('./')
})

type Entry = { amount: string; category: string; date?: string; memo?: string }

async function add(page: Page, { amount, category, date, memo }: Entry) {
  const form = page.getByRole('form', { name: '지출 입력' })
  await form.getByLabel('금액').fill(amount)
  await form.getByRole('radio', { name: category, exact: true }).check()
  if (date) await form.getByLabel('날짜').fill(date)
  if (memo) await form.getByLabel('메모').fill(memo)
  await form.getByRole('button', { name: '저장' }).click()
}

const list = (page: Page) => page.getByRole('region', { name: /지출 목록/ }).getByRole('listitem')
const breakdown = (page: Page) => page.getByRole('region', { name: '분류별 합계' }).getByRole('listitem')
const toNumber = (text: string) => Number(text.replace(/[^\d]/g, ''))

test('완료 기준 1: 저장하면 목록에 바로 보인다', async ({ page }) => {
  await add(page, { amount: '12000', category: '식비', memo: '점심 김치찌개' })

  await expect(list(page)).toHaveCount(1)
  await expect(list(page)).toContainText('점심 김치찌개')
  await expect(list(page)).toContainText('1월 15일')
  await expect(list(page)).toContainText('식비')
  await expect(list(page)).toContainText('12,000원')
  await expect(page.getByLabel('금액')).toHaveValue('')
})

test('완료 기준 1: 다른 달의 지출을 저장하면 그 달을 보여 준다', async ({ page }) => {
  await add(page, { amount: '5000', category: '교통', date: '2026-12-31', memo: '택시' })
  await expect(page.getByLabel('볼 달')).toHaveValue('2026-12')
  await expect(list(page)).toContainText('택시')
})

test('완료 기준 2: 고치고 지울 수 있고 새로고침해도 남는다', async ({ page }) => {
  await add(page, { amount: '4500', category: '카페·간식', memo: '라테' })
  await add(page, { amount: '1500', category: '교통', memo: '버스' })
  await page.reload()
  await expect(list(page)).toHaveCount(2)

  await list(page).filter({ hasText: '라테' }).getByRole('button', { name: '고치기' }).click()
  const edit = page.getByRole('form', { name: '지출 고치기' })
  await expect(edit.getByLabel('금액')).toHaveValue('4,500')
  await edit.getByLabel('금액').fill('5000')
  await edit.getByLabel('메모').fill('바닐라 라테')
  await edit.getByRole('button', { name: '고친 내용 저장' }).click()
  await expect(list(page).filter({ hasText: '바닐라 라테' })).toContainText('5,000원')

  page.once('dialog', (d) => d.dismiss())
  await list(page).filter({ hasText: '버스' }).getByRole('button', { name: '지우기' }).click()
  await expect(list(page)).toHaveCount(2)

  page.once('dialog', (d) => d.accept())
  await list(page).filter({ hasText: '버스' }).getByRole('button', { name: '지우기' }).click()
  await expect(list(page)).toHaveCount(1)

  await page.reload()
  await expect(list(page)).toHaveCount(1)
  await expect(list(page)).toContainText('바닐라 라테')
  await expect(page.getByTestId('total')).toHaveText('5,000원')
})

test('완료 기준 3: 고른 달의 총합과 분류별 합계가 목록과 일치한다', async ({ page }) => {
  await add(page, { amount: '12000', category: '식비' })
  await add(page, { amount: '8000', category: '식비', date: '2027-01-01' })
  await add(page, { amount: '1500', category: '교통', date: '2027-01-31' })
  await add(page, { amount: '99000', category: '의료', date: '2026-12-31' })

  await page.getByLabel('볼 달').fill('2027-01')
  await expect(list(page)).toHaveCount(3)
  await expect(page.getByTestId('total')).toHaveText('21,500원')
  await expect(breakdown(page)).toHaveText([/식비20,000원/, /교통1,500원/])
  const amounts = await list(page).locator('.money').allTextContents()
  expect(amounts.map(toNumber).reduce((a, b) => a + b, 0)).toBe(21500)

  await page.getByRole('button', { name: '이전 달' }).click()
  await expect(page.getByTestId('total')).toHaveText('99,000원')
  await expect(breakdown(page)).toHaveText([/의료99,000원/])
  await expect(list(page)).toHaveCount(1)
})

test('빠진 입력을 알려 주고 저장하지 않는다', async ({ page }) => {
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('분류를 골라 주세요.')).toBeVisible()
  await expect(page.getByText(/1원부터/)).toBeVisible()
  await expect(list(page)).toHaveCount(0)
})

test('읽을 수 없는 기록을 덮어쓰지 않는다', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('expense-tracker', '{깨진 기록'))
  await page.reload()
  await add(page, { amount: '1000', category: '기타' })
  await expect(page.getByRole('alert')).toContainText('읽지 못했어요')
  expect(await page.evaluate(() => localStorage.getItem('expense-tracker'))).toBe('{깨진 기록')
  await expect(page.getByLabel('금액')).toHaveValue('1,000')
})

test('저장 공간이 없으면 알리고 입력한 내용을 남긴다', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await add(page, { amount: '1000', category: '기타' })
  await expect(page.getByRole('alert')).toContainText('저장하지 못했어요')
  await expect(page.getByLabel('금액')).toHaveValue('1,000')
  await expect(list(page)).toHaveCount(0)
})

test('다른 탭에서 적은 기록을 잃지 않는다', async ({ page, context }) => {
  const other = await context.newPage()
  await other.clock.setFixedTime(new Date('2027-01-15T08:00:00+09:00'))
  await other.goto('./')
  await add(page, { amount: '1000', category: '식비' })
  await expect(list(other)).toHaveCount(1)
  await add(other, { amount: '2000', category: '식비' })
  await expect(list(page)).toHaveCount(2)
})

test('금액 중간을 고쳐도 커서가 튀지 않는다', async ({ page }) => {
  const amount = page.getByLabel('금액')
  await amount.fill('123000')
  await amount.blur()
  await expect(amount).toHaveValue('123,000')
  await amount.press('Home')
  await amount.press('ArrowRight')
  await amount.pressSequentially('45')
  await amount.blur()
  await expect(amount).toHaveValue('14,523,000')
})

test('볼 달의 연도를 키보드로 칠 수 있다', async ({ page }) => {
  const month = page.getByLabel('볼 달')
  await month.focus()
  // 테스트 브라우저에서는 월 칸 다음이 연도 칸이다.
  await month.press('Tab')
  await page.keyboard.type('2026')
  await expect(month).toHaveValue('2026-01')
})

test('고치는 중에 새 지출을 적거나 달을 옮겨도 고치던 내용을 잃지 않는다', async ({ page }) => {
  await add(page, { amount: '4500', category: '카페·간식', memo: '라테' })
  await list(page).getByRole('button', { name: '고치기' }).click()
  const edit = page.getByRole('form', { name: '지출 고치기' })
  await edit.getByLabel('메모').fill('고치는 중')

  await add(page, { amount: '1500', category: '교통', date: '2026-12-31' })
  await expect(page.getByRole('status')).toContainText('2026년 12월에 1,500원')
  await expect(edit.getByLabel('메모')).toHaveValue('고치는 중')

  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: '이전 달' }).click()
  await expect(edit.getByLabel('메모')).toHaveValue('고치는 중')

  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '이전 달' }).click()
  await expect(page.getByTestId('total')).toHaveText('1,500원')
})

test('다른 탭에서 고친 칸을 되돌리지 않는다', async ({ page, context }) => {
  await add(page, { amount: '1000', category: '식비' })
  const other = await context.newPage()
  await other.clock.setFixedTime(new Date('2027-01-15T08:00:00+09:00'))
  await other.goto('./')
  const edit = (p: Page) => p.getByRole('form', { name: '지출 고치기' })

  await list(page).getByRole('button', { name: '고치기' }).click()
  await list(other).getByRole('button', { name: '고치기' }).click()
  await edit(other).getByLabel('금액').fill('7777')
  await edit(other).getByRole('button', { name: '고친 내용 저장' }).click()
  await expect(page.getByTestId('total')).toHaveText('7,777원')

  await edit(page).getByLabel('메모').fill('김밥')
  await edit(page).getByRole('button', { name: '고친 내용 저장' }).click()
  await expect(list(page)).toContainText('김밥')
  await expect(list(page)).toContainText('7,777원')
})

const backupFile = (text: string) => ({
  name: '백업.json',
  mimeType: 'application/json',
  buffer: Buffer.from(text),
})

test('백업: 기록이 모두 지워져도 파일로 되살린다', async ({ page }) => {
  await add(page, { amount: '12000', category: '식비', memo: '점심' })
  await add(page, { amount: '99000', category: '의료', date: '2026-11-30' })
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('expense-tracker')!))
  const before = await stored()

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '파일로 백업' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('expense-backup-2027-01-15.json')
  const text = await readFile(await download.path(), 'utf8')

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(list(page)).toHaveCount(0)

  page.once('dialog', (d) => d.accept())
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '백업 불러오기' }).click()
  await (await choosing).setFiles(backupFile(text))
  await expect(page.getByRole('status')).toHaveText('기록 2건을 되살렸어요.')
  await expect(page.getByRole('status')).toBeInViewport()
  await expect(page.getByTestId('total')).toHaveText('12,000원')
  expect(await stored()).toEqual(before)

  // 같은 파일을 다시 불러와도 늘지 않는다.
  await page.getByLabel('백업 파일').setInputFiles(backupFile(text))
  await expect(page.getByRole('status')).toHaveText('백업 파일의 기록이 이미 모두 있어요.')
  expect(await stored()).toEqual(before)
})

test('백업: 지금 기록은 지키고, 이 달에 없으면 되살린 달을 보여 준다', async ({ page }) => {
  await add(page, { amount: '1000', category: '식비', memo: '옛 메모' })
  await add(page, { amount: '5000', category: '교통', date: '2026-12-31', memo: '택시' })
  const text = (await page.evaluate(() => localStorage.getItem('expense-tracker')))!
  page.on('dialog', (d) => d.accept())
  await list(page).getByRole('button', { name: '지우기' }).click()
  await page.getByRole('button', { name: '다음 달' }).click()
  await list(page).getByRole('button', { name: '고치기' }).click()
  const edit = page.getByRole('form', { name: '지출 고치기' })
  await edit.getByLabel('메모').fill('새 메모')
  await edit.getByRole('button', { name: '고친 내용 저장' }).click()

  await page.getByLabel('백업 파일').setInputFiles(backupFile(text))
  await expect(page.getByRole('status')).toHaveText('기록 1건을 되살렸어요.')
  await expect(page.getByLabel('볼 달')).toHaveValue('2026-12')
  await expect(list(page)).toContainText('택시')
  await page.getByRole('button', { name: '다음 달' }).click()
  await expect(list(page)).toContainText('새 메모')
})

test('백업: 잘못된 파일이나 취소는 기록을 바꾸지 않는다', async ({ page }) => {
  await add(page, { amount: '1000', category: '식비' })
  const stored = () => page.evaluate(() => localStorage.getItem('expense-tracker'))
  const before = (await stored())!
  const input = page.getByLabel('백업 파일')
  for (const bad of ['사진', '{"version":2,"expenses":[]}', before.replace('1000', '-1')]) {
    await input.setInputFiles(backupFile(bad))
    await expect(page.getByRole('alert')).toContainText('백업 파일이 아니거나')
    await page.getByRole('button', { name: '백업 불러오기' }).click() // 파일을 고르지 않고 닫은 경우
    expect(await stored()).toBe(before)
  }
  page.once('dialog', (d) => d.dismiss())
  await input.setInputFiles(backupFile(before.replace(/"id":"[^"]+"/, '"id":"other"')))
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await stored()).toBe(before)
})

test('백업: 읽을 수 없는 기록으로 빈 백업을 만들거나 덮어쓰지 않는다', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('expense-tracker', '{깨진 기록'))
  await page.reload()
  let surprises = 0
  page.on('download', () => surprises++)
  page.on('dialog', (d) => {
    surprises++
    void d.accept()
  })
  const alert = page.getByRole('alert')
  const scrollDown = () => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))

  await page.getByRole('button', { name: '파일로 백업' }).click()
  await expect(alert).toBeInViewport({ ratio: 1 })
  await scrollDown()
  await expect(alert).not.toBeInViewport({ ratio: 1 })
  const expense = { id: 'a', amount: 1, date: '2027-01-01', category: 'etc', memo: '', createdAt: 1 }
  await page
    .getByLabel('백업 파일')
    .setInputFiles(backupFile(JSON.stringify({ version: 1, expenses: [expense] })))
  await expect(alert).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => localStorage.getItem('expense-tracker'))).toBe('{깨진 기록')
  expect(surprises).toBe(0)
})

for (const [outcome, notice] of [
  ['done', '기록 1건을 백업 파일로 내보냈어요.'],
  ['AbortError', ''],
] as const) {
  test(`백업: 공유 시트가 있으면 내려받지 않고 공유한다 (${outcome})`, async ({ page }) => {
    await add(page, { amount: '1000', category: '식비' })
    await page.evaluate((result) => {
      navigator.canShare = () => true
      navigator.share = async (data) => {
        document.title = data!.files![0]!.name
        if (result !== 'done') throw new DOMException('', result)
      }
    }, outcome)
    let downloads = 0
    page.on('download', () => downloads++)
    await page.getByRole('button', { name: '파일로 백업' }).click()
    await expect(page).toHaveTitle('expense-backup-2027-01-15.json')
    if (notice) await expect(page.getByRole('status')).toHaveText(notice)
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(downloads).toBe(0)
  })
}

test('백업: 브라우저가 공유를 거절하면 내려받는다', async ({ page }) => {
  await add(page, { amount: '1000', category: '식비' })
  await page.evaluate(() => {
    navigator.canShare = () => true
    navigator.share = () => Promise.reject(new DOMException('', 'NotAllowedError'))
  })
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '파일로 백업' }).click()
  await downloading
  await expect(page.getByRole('status')).toContainText('내려받아요')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`안내 글자와 분류 버튼 테두리가 잘 보인다 (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    const contrast = await page.evaluate(() => {
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map((v) => {
          const c = Number(v) / 255
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        }) as [number, number, number]
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const ratio = (a: string, b: string) => {
        const [x, y] = [luminance(a), luminance(b)]
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
      }
      const surface = getComputedStyle(document.querySelector('.form')!).backgroundColor
      const input = document.querySelector('.amount-input input')!
      const chip = document.querySelector('.chip span')!
      return {
        placeholder: ratio(getComputedStyle(input, '::placeholder').color, surface),
        chipBorder: ratio(getComputedStyle(chip).borderTopColor, surface),
      }
    })
    // WCAG AA: 글자는 4.5:1, 조작 요소의 테두리는 3:1 이상
    expect.soft(contrast.placeholder).toBeGreaterThanOrEqual(4.5)
    expect.soft(contrast.chipBorder).toBeGreaterThanOrEqual(3)
  })
}
