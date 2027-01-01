import { isValidDate, MAX_AMOUNT, type Expense } from './expense'

export const STORAGE_KEY = 'expense-tracker'
const VERSION = 1

type Store = Pick<Storage, 'getItem' | 'setItem'>

export class StorageReadError extends Error {}

function isExpense(value: unknown): value is Expense {
  if (typeof value !== 'object' || value === null) return false
  const e = value as Record<string, unknown>
  return (
    typeof e.id === 'string' &&
    Number.isInteger(e.amount) &&
    (e.amount as number) >= 1 &&
    (e.amount as number) <= MAX_AMOUNT &&
    typeof e.date === 'string' &&
    isValidDate(e.date) &&
    typeof e.category === 'string' &&
    typeof e.memo === 'string' &&
    typeof e.createdAt === 'number'
  )
}

/**
 * 읽을 수 없는 데이터를 빈 목록으로 취급하면 다음 저장 때 기록이 지워진다.
 * 그래서 예외를 던지고, 원본은 그대로 둔다.
 */
export function loadExpenses(store: Store): Expense[] {
  let data: unknown
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (raw === null) return []
    data = JSON.parse(raw)
  } catch (cause) {
    throw new StorageReadError('저장된 기록을 읽지 못했어요.', { cause })
  }
  const { version, expenses } = (data ?? {}) as Record<string, unknown>
  if (version !== VERSION || !Array.isArray(expenses) || !expenses.every(isExpense)) {
    throw new StorageReadError('저장된 기록의 형식이 예상과 달라요.')
  }
  return expenses
}

export function saveExpenses(store: Store, expenses: Expense[]): void {
  store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, expenses }))
}
