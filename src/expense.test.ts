import { describe, expect, it } from 'vitest'
import {
  expensesInMonth,
  isValidDate,
  parseAmount,
  shiftMonth,
  summarize,
  toLocalDate,
  type Expense,
} from './expense'

const expense = (over: Partial<Expense>): Expense => ({
  id: 'x',
  amount: 1000,
  date: '2027-01-15',
  category: 'food',
  memo: '',
  createdAt: 0,
  ...over,
})

describe('parseAmount', () => {
  it.each([
    ['12000', 12000],
    ['12,000', 12000],
    ['1', 1],
    ['999999999', 999999999],
  ])('%s을 읽는다', (text, expected) => expect(parseAmount(text)).toBe(expected))

  it.each(['', '0', '-5', '1.5', '만원', '1000000000'])('%j는 거절한다', (text) =>
    expect(parseAmount(text)).toBeNull(),
  )
})

describe('날짜', () => {
  it('없는 날짜와 범위 밖 날짜를 거절한다', () => {
    expect(isValidDate('2028-02-29')).toBe(true)
    for (const d of ['2027-02-29', '2027-13-01', '1999-12-31', '2100-01-01', '']) {
      expect(isValidDate(d)).toBe(false)
    }
  })

  it('UTC가 아니라 현지 날짜를 쓴다', () => {
    expect(toLocalDate(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01')
    expect(toLocalDate(new Date(2027, 0, 1, 23, 55))).toBe('2027-01-01')
  })

  it('해를 넘겨 달을 옮긴다', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

describe('월별 목록과 합계', () => {
  it('고른 달만 최근 순으로 보여 준다', () => {
    const list = expensesInMonth(
      [
        expense({ id: 'old', date: '2027-01-01' }),
        expense({ id: 'first', createdAt: 1 }),
        expense({ id: 'second', createdAt: 2 }),
        expense({ id: 'december', date: '2026-12-31' }),
        expense({ id: 'february', date: '2027-02-01' }),
      ],
      '2027-01',
    )
    expect(list.map((e) => e.id)).toEqual(['second', 'first', 'old'])
  })

  it('분류별 합계를 더하면 총합과 같다', () => {
    const { total, byCategory } = summarize([
      expense({ amount: 1000 }),
      expense({ amount: 2500 }),
      expense({ amount: 9000, category: 'transport' }),
      expense({ amount: 300, category: '지금은 없는 분류' }),
    ])
    expect(total).toBe(12800)
    expect(byCategory.map((c) => [c.label, c.amount])).toEqual([
      ['교통', 9000],
      ['식비', 3500],
      ['기타', 300],
    ])
  })
})
