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
    // 백업 파일의 1e999는 Infinity로 읽히고, 저장하면 null이 되어 전체 기록을 못 읽게 된다.
    Number.isFinite(e.createdAt)
  )
}

/** 저장소와 백업 파일이 같은 형식을 쓴다. 한 건이라도 잘못되면 전체를 거절한다. */
function parseExpenses(raw: string): Expense[] {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch (cause) {
    throw new StorageReadError('기록을 읽지 못했어요.', { cause })
  }
  const { version, expenses } = (data ?? {}) as Record<string, unknown>
  if (version !== VERSION || !Array.isArray(expenses) || !expenses.every(isExpense)) {
    throw new StorageReadError('기록의 형식이 예상과 달라요.')
  }
  return expenses
}

const serialize = (expenses: Expense[]) => JSON.stringify({ version: VERSION, expenses })

/**
 * 읽을 수 없는 데이터를 빈 목록으로 취급하면 다음 저장 때 기록이 지워진다.
 * 그래서 예외를 던지고, 원본은 그대로 둔다.
 */
export function loadExpenses(store: Store): Expense[] {
  let raw: string | null
  try {
    raw = store.getItem(STORAGE_KEY)
  } catch (cause) {
    throw new StorageReadError('저장소를 열지 못했어요.', { cause })
  }
  return raw === null ? [] : parseExpenses(raw)
}

export function saveExpenses(store: Store, expenses: Expense[]): void {
  store.setItem(STORAGE_KEY, serialize(expenses))
}

export const toBackup = serialize

/** 파일은 누가 고쳤을 수 있으므로 아는 칸만 가져오고, 같은 id는 처음 것만 쓴다. */
export function parseBackup(text: string): Expense[] {
  const byId = new Map<string, Expense>()
  for (const { id, amount, date, category, memo, createdAt } of parseExpenses(text)) {
    if (!byId.has(id)) byId.set(id, { id, amount, date, category, memo, createdAt })
  }
  return [...byId.values()]
}

/** 지금 없는 기록만 고른다. 백업한 뒤에 고친 내용을 옛 내용으로 되돌리지 않는다. */
export function missingFrom(current: Expense[], backup: Expense[]): Expense[] {
  const ids = new Set(current.map((e) => e.id))
  return backup.filter((e) => !ids.has(e.id))
}
