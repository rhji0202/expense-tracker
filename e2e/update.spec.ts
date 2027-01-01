import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// page.route를 쓰면 브라우저 캐시가 꺼진다. 캐시된 옛 화면을 확인해야 해서
// GitHub Pages처럼 10분 캐시를 주는 진짜 서버로 빌드 결과를 제공한다.
const BASE = '/expense-tracker/'
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css' }

let server: Server
let url: string
let deployed: 'old' | 'new'
let down: boolean

test.beforeEach(async () => {
  deployed = 'old'
  down = false
  server = createServer(async (req, res) => {
    if (down) return req.socket.destroy()
    const path = req.url!.slice(BASE.length)
    const headers = { 'cache-control': 'max-age=600' }
    if (path === '') {
      let html = await readFile('dist/index.html', 'utf8')
      if (deployed === 'new') {
        html = html.replace(/index-[^"]+\.js/, '$&?new').replace('<title>', '<title>새 ')
      }
      return res.writeHead(200, { ...headers, 'content-type': 'text/html' }).end(html)
    }
    const file = path.split('?')[0]!
    res.writeHead(200, { ...headers, 'content-type': TYPES[extname(file)] ?? 'text/plain' })
    res.end(await readFile(`dist/${file}`))
  })
  await new Promise<void>((done) => server.listen(0, 'localhost', done))
  url = `http://localhost:${(server.address() as AddressInfo).port}${BASE}`
})

test.afterEach(() => {
  server.closeAllConnections()
  server.close()
})

const notice = (page: Page) => page.getByText('새 버전이 있어요.')
const reload = (page: Page) => page.getByRole('button', { name: '새로고침' })
const isOld = (page: Page) => expect(page).toHaveTitle('지출 기록')
const isNew = (page: Page) => expect(page).toHaveTitle('새 지출 기록')

/** 앱이 떠난 화면에서 돌아온 것처럼 알리고, 확인 요청이 끝날 때까지 기다린다. */
async function comeBack(page: Page) {
  const checked = page.waitForEvent('requestfinished', (r) => r.resourceType() === 'fetch')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await checked
}

async function openThenDeploy(page: Page) {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  deployed = 'new'
  await comeBack(page)
  await expect(notice(page)).toBeVisible()
}

test('새 버전이 없으면 알리지 않는다', async ({ page }) => {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  await comeBack(page)
  // 나타나지 않는 것을 보려면 응답을 처리할 시간을 주어야 한다.
  await page.waitForTimeout(300)
  await expect(notice(page)).toBeHidden()
})

test('앱에 돌아오면 새 버전을 알리고, 새로고침하면 기록을 지킨 채 새 화면이 된다', async ({ page }) => {
  await page.goto(url)
  await page.getByLabel('금액').fill('12000')
  await page.getByRole('radio', { name: '식비', exact: true }).check()
  await page.getByRole('button', { name: '저장' }).click()
  await page.waitForLoadState('networkidle')
  deployed = 'new'
  await comeBack(page)
  const stored = await page.evaluate(() => localStorage.getItem('expense-tracker'))

  // 저장을 마쳤으니 묻지 않는다. 물으면 Playwright가 취소를 눌러 새 화면이 되지 않는다.
  await reload(page).click()
  await isNew(page)
  await page.waitForLoadState('networkidle')
  await expect(notice(page)).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('expense-tracker'))).toBe(stored)
  await expect(page.getByTestId('total')).toHaveText('12,000원')
})

test('캐시된 옛 화면이 열려도 새 버전을 알리고, 다음에는 새 화면이 열린다', async ({ page }) => {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  await page.goto('about:blank')
  deployed = 'new'
  await page.goto(url)
  await isOld(page)
  await expect(notice(page)).toBeVisible()

  await page.goto('about:blank')
  await page.goto(url)
  await isNew(page)
})

test('적던 내용이 있으면 묻고, 취소하면 그대로 둔다', async ({ page }) => {
  await openThenDeploy(page)
  await page.getByLabel('금액').fill('7000')

  let asked = page.waitForEvent('dialog')
  let click = reload(page).click()
  let dialog = await asked
  expect(dialog.message()).toContain('저장하지 않은 내용이 사라져요')
  await dialog.dismiss()
  await click
  await isOld(page)
  await expect(page.getByLabel('금액')).toHaveValue('7,000')

  asked = page.waitForEvent('dialog')
  click = reload(page).click()
  dialog = await asked
  await dialog.accept()
  await click
  await isNew(page)
})

test('고치던 내용이 있어도 묻는다', async ({ page }) => {
  await page.goto(url)
  await page.getByLabel('금액').fill('4500')
  await page.getByRole('radio', { name: '교통', exact: true }).check()
  await page.getByRole('button', { name: '저장' }).click()
  await page.waitForLoadState('networkidle')
  deployed = 'new'
  await comeBack(page)
  await page.getByRole('button', { name: '고치기' }).click()
  const memo = page.getByRole('form', { name: '지출 고치기' }).getByLabel('메모')
  await memo.fill('버스')

  const asked = page.waitForEvent('dialog')
  const click = reload(page).click()
  await (await asked).dismiss()
  await click
  await isOld(page)
  await expect(memo).toHaveValue('버스')
})

test('연결이 끊기면 새로고침하지 않고 알린다', async ({ page }) => {
  await openThenDeploy(page)
  await page.getByLabel('메모').fill('라테')
  down = true
  await reload(page).click()
  await expect(page.getByText('연결하지 못했어요.')).toBeVisible()
  await expect(page.getByLabel('메모')).toHaveValue('라테')
  await expect(reload(page)).toBeEnabled()

  down = false
  page.once('dialog', (d) => d.accept())
  await reload(page).click()
  await isNew(page)
})
