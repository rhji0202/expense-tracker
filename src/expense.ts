/** 저장되는 값은 id이므로 label은 기록을 건드리지 않고 바꿀 수 있다. */
export const CATEGORIES = [
  { id: 'food', label: '식비' },
  { id: 'cafe', label: '카페·간식' },
  { id: 'transport', label: '교통' },
  { id: 'household', label: '생활용품' },
  { id: 'housing', label: '주거·통신' },
  { id: 'medical', label: '의료' },
  { id: 'leisure', label: '여가' },
  { id: 'etc', label: '기타' },
] as const

export type ExpenseInput = {
  /** 원 단위 정수 */
  amount: number
  /** YYYY-MM-DD, 휴대폰의 현지 날짜 */
  date: string
  category: string
  memo: string
}

export type Expense = ExpenseInput & {
  id: string
  /** 같은 날짜 안에서 최근에 적은 것을 위로 올리는 데 쓴다. */
  createdAt: number
}

export const MAX_AMOUNT = 999_999_999
export const AMOUNT_ERROR = '1원부터 999,999,999원까지 숫자로 적어 주세요.'
export const MAX_MEMO = 100
export const MIN_DATE = '2000-01-01'
export const MAX_DATE = '2099-12-31'

/** 목록에 없는 분류는 '기타'로 보여 준다. 그래야 합계에서 빠지지 않는다. */
export function resolveCategory(id: string) {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1]!
}

/** "12,000"처럼 쉼표가 있어도 읽는다. 1원 이상의 정수가 아니면 null. */
export function parseAmount(text: string): number | null {
  const digits = text.replace(/[,\s]/g, '')
  if (!/^\d+$/.test(digits)) return null
  const amount = Number(digits)
  return amount >= 1 && amount <= MAX_AMOUNT ? amount : null
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < MIN_DATE || date > MAX_DATE) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  // 2월 30일처럼 없는 날짜는 다른 날로 밀리거나 Invalid Date가 된다.
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

/** toISOString은 UTC라서 한국의 오전 9시 전에는 어제가 된다. 현지 날짜를 직접 만든다. */
export function toLocalDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export const monthOf = (date: string) => date.slice(0, 7)

export function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number) as [number, number]
  const index = year * 12 + (m - 1) + by
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

export function expensesInMonth(expenses: Expense[], month: string): Expense[] {
  return expenses
    .filter((e) => monthOf(e.date) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

/** 화면의 목록과 같은 배열을 받아 더하므로 합계와 목록이 어긋나지 않는다. */
export function summarize(expenses: Expense[]) {
  const sums = new Map<string, number>()
  let total = 0
  for (const e of expenses) {
    const { id } = resolveCategory(e.category)
    sums.set(id, (sums.get(id) ?? 0) + e.amount)
    total += e.amount
  }
  const byCategory = CATEGORIES.filter((c) => sums.has(c.id))
    .map((c) => ({ ...c, amount: sums.get(c.id)! }))
    .sort((a, b) => b.amount - a.amount)
  return { total, byCategory }
}

const won = new Intl.NumberFormat('ko-KR')
export const formatNumber = (n: number) => won.format(n)
export const formatWon = (n: number) => `${won.format(n)}원`
