import { describe, expect, it } from 'vitest'
import { budgetFor, periodLabel, withBudget, type Budget } from './budget'

const jan: Budget = { month: '2027-01', amount: 500_000 }
const mar: Budget = { month: '2027-03', amount: 600_000 }

describe('예산', () => {
  it.each([
    ['2026-12', null],
    ['2027-01', 500_000],
    ['2027-02', 500_000],
    ['2027-03', 600_000],
    ['2028-01', 600_000],
  ])('%s의 예산은 그 달이나 그 앞에서 마지막으로 정한 금액이다', (month, amount) =>
    expect(budgetFor([mar, jan], month)).toBe(amount))

  it('바꾼 달부터 적용하고 앞 달은 그대로 둔다', () => {
    const next = withBudget([jan], mar)
    expect(budgetFor(next, '2027-02')).toBe(500_000)
    expect(budgetFor(next, '2027-03')).toBe(600_000)
  })

  it('없앤 달부터 예산이 없다', () => {
    const next = withBudget([jan], { month: '2027-02', amount: null })
    expect(budgetFor(next, '2027-01')).toBe(500_000)
    expect(budgetFor(next, '2027-02')).toBe(null)
    expect(withBudget([jan], { month: '2027-01', amount: null })).toEqual([])
  })

  it('예산을 모두 없애면 아무것도 남기지 않는다', () => {
    const ended = withBudget([jan], { month: '2027-02', amount: null })
    expect(withBudget(ended, { month: '2027-01', amount: null })).toEqual([])
  })

  it('이어지는 금액과 같으면 따로 적지 않는다', () =>
    expect(withBudget([jan], { month: '2027-02', amount: 500_000 })).toEqual([jan]))

  it('예산이 쓰이는 기간을 알려 준다', () => {
    expect(periodLabel([mar], '2027-03')).toBe('2027년 3월부터')
    expect(periodLabel([mar], '2027-02')).toBe('2027년 2월')
    expect(periodLabel([mar], '2026-12')).toBe('2026년 12월부터 2027년 2월까지')
  })
})
