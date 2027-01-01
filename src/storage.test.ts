import { describe, expect, it } from 'vitest'
import type { Expense } from './expense'
import {
  BUDGET_KEY,
  loadBudgets,
  loadExpenses,
  missingFrom,
  parseBackup,
  saveBudgets,
  saveExpenses,
  STORAGE_KEY,
  StorageReadError,
  toBackup,
} from './storage'

function fakeStore(raw?: string, key = STORAGE_KEY) {
  const data = new Map<string, string>(raw === undefined ? [] : [[key, raw]])
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

const sample: Expense = {
  id: 'a',
  amount: 4500,
  date: '2027-01-01',
  category: 'cafe',
  memo: '라테',
  createdAt: 1,
}

describe('저장소', () => {
  it('처음에는 비어 있다', () => expect(loadExpenses(fakeStore())).toEqual([]))

  it('저장한 것을 그대로 읽는다', () => {
    const store = fakeStore()
    saveExpenses(store, [sample])
    expect(loadExpenses(store)).toEqual([sample])
  })

  it.each([
    ['깨진 JSON', '{'],
    ['null', 'null'],
    ['모르는 버전', '{"version":2,"expenses":[]}'],
    ['잘못된 금액', JSON.stringify({ version: 1, expenses: [{ ...sample, amount: '4500' }] })],
  ])('%s은 빈 목록으로 넘기지 않고 예외를 던진다', (_, raw) => {
    expect(() => loadExpenses(fakeStore(raw))).toThrow(StorageReadError)
  })
})

const budgets = [
  { month: '2027-01', amount: 500_000 },
  { month: '2027-03', amount: null },
]

describe('예산 저장소', () => {
  it('저장한 것을 그대로 읽고 지출은 건드리지 않는다', () => {
    const store = fakeStore()
    expect(loadBudgets(store)).toEqual([])
    saveExpenses(store, [sample])
    saveBudgets(store, budgets)
    expect(loadBudgets(store)).toEqual(budgets)
    expect(loadExpenses(store)).toEqual([sample])
  })

  it.each([
    ['없는 달', { month: '2027-13', amount: 1 }],
    ['0원', { month: '2027-01', amount: 0 }],
    ['빠진 금액', { month: '2027-01' }],
  ])('%s은 예외를 던진다', (_, bad) => {
    const raw = JSON.stringify({ version: 1, budgets: [bad] })
    expect(() => loadBudgets(fakeStore(raw, BUDGET_KEY))).toThrow(StorageReadError)
    const file = JSON.stringify({ version: 1, expenses: [sample], budgets: [bad] })
    expect(() => parseBackup(file)).toThrow(StorageReadError)
  })
})

describe('백업', () => {
  it('내보낸 것을 그대로 되살린다', () => {
    const data = { expenses: [sample], budgets }
    expect(parseBackup(toBackup(data))).toEqual(data)
  })

  it('예산이 생기기 전에 만든 백업도 읽는다', () =>
    expect(parseBackup(JSON.stringify({ version: 1, expenses: [sample] }))).toEqual({
      expenses: [sample],
      budgets: [],
    }))

  it('모르는 칸은 버리고 같은 id는 한 번만 가져온다', () => {
    const expenses = [{ ...sample, extra: 1 }, { ...sample, amount: 1 }]
    expect(parseBackup(JSON.stringify({ version: 1, expenses })).expenses).toEqual([sample])
  })

  it('저장하면 null이 되는 무한대를 거절한다', () => {
    const text = toBackup({ expenses: [sample], budgets: [] }).replace('"createdAt":1', '"createdAt":1e999')
    expect(() => parseBackup(text)).toThrow(StorageReadError)
  })

  it('지금 있는 기록은 빼고 고른다', () => {
    const edited = { ...sample, amount: 9000 }
    const other = { ...sample, id: 'b' }
    expect(missingFrom([edited], [sample, other])).toEqual([other])
  })
})
