import type { Budget } from './budget'
import { isValidDate, MAX_AMOUNT, type Expense } from './expense'

export const STORAGE_KEY = 'expense-tracker'
/** 지출과 따로 둔다. 그래야 예산을 모르는 옛 화면이 지출을 저장할 때 예산을 지우지 않는다. */
export const BUDGET_KEY = 'expense-tracker-budget'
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

function isBudget(value: unknown): value is Budget {
  if (typeof value !== 'object' || value === null) return false
  const { month, amount } = value as Record<string, unknown>
  return (
    typeof month === 'string' &&
    isValidDate(`${month}-01`) &&
    (amount === null ||
      (Number.isInteger(amount) && (amount as number) >= 1 && (amount as number) <= MAX_AMOUNT))
  )
}

function parse(raw: string): Record<string, unknown> {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch (cause) {
    throw new StorageReadError('기록을 읽지 못했어요.', { cause })
  }
  const fields = (data ?? {}) as Record<string, unknown>
  if (fields.version !== VERSION) throw new StorageReadError('모르는 버전이에요.')
  return fields
}

/** 저장소와 백업 파일이 같은 검사를 쓴다. 한 건이라도 잘못되면 전체를 거절한다. */
function checkAll<T>(list: unknown, isItem: (value: unknown) => value is T): T[] {
  if (!Array.isArray(list) || !list.every(isItem)) {
    throw new StorageReadError('기록의 형식이 예상과 달라요.')
  }
  return list
}

/**
 * 읽을 수 없는 데이터를 빈 목록으로 취급하면 다음 저장 때 기록이 지워진다.
 * 그래서 예외를 던지고, 원본은 그대로 둔다.
 */
function load(store: Store, key: string): Record<string, unknown> | null {
  let raw: string | null
  try {
    raw = store.getItem(key)
  } catch (cause) {
    throw new StorageReadError('저장소를 열지 못했어요.', { cause })
  }
  return raw === null ? null : parse(raw)
}

export function loadExpenses(store: Store): Expense[] {
  const data = load(store, STORAGE_KEY)
  return data ? checkAll(data.expenses, isExpense) : []
}

export function saveExpenses(store: Store, expenses: Expense[]): void {
  store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, expenses }))
}

export function loadBudgets(store: Store): Budget[] {
  const data = load(store, BUDGET_KEY)
  return data ? checkAll(data.budgets, isBudget) : []
}

export function saveBudgets(store: Store, budgets: Budget[]): void {
  store.setItem(BUDGET_KEY, JSON.stringify({ version: VERSION, budgets }))
}

export type BackupData = { expenses: Expense[]; budgets: Budget[] }

export const toBackup = ({ expenses, budgets }: BackupData) =>
  JSON.stringify({ version: VERSION, expenses, budgets })

/** 파일은 누가 고쳤을 수 있으므로 아는 칸만 가져오고, 같은 id는 처음 것만 쓴다. */
export function parseBackup(text: string): BackupData {
  const data = parse(text)
  const byId = new Map<string, Expense>()
  for (const { id, amount, date, category, memo, createdAt } of checkAll(
    data.expenses,
    isExpense,
  )) {
    if (!byId.has(id)) byId.set(id, { id, amount, date, category, memo, createdAt })
  }
  // 예산이 생기기 전에 만든 백업에는 이 칸이 없다.
  const budgets = new Map<string, Budget>()
  for (const { month, amount } of checkAll(data.budgets ?? [], isBudget)) {
    if (!budgets.has(month)) budgets.set(month, { month, amount })
  }
  return { expenses: [...byId.values()], budgets: [...budgets.values()] }
}

/** 지금 없는 기록만 고른다. 백업한 뒤에 고친 내용을 옛 내용으로 되돌리지 않는다. */
export function missingFrom(current: Expense[], backup: Expense[]): Expense[] {
  const ids = new Set(current.map((e) => e.id))
  return backup.filter((e) => !ids.has(e.id))
}
