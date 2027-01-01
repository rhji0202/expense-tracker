import { describe, expect, it } from 'vitest'
import type { Expense } from './expense'
import { loadExpenses, saveExpenses, STORAGE_KEY, StorageReadError } from './storage'

function fakeStore(raw?: string) {
  const data = new Map<string, string>(raw === undefined ? [] : [[STORAGE_KEY, raw]])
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
