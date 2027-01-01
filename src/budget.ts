import { shiftMonth } from './expense'

/** month부터 한 달에 amount원. 다음에 정한 달의 바로 앞 달까지 이어진다. null은 예산이 없다는 뜻이다. */
export type Budget = { month: string; amount: number | null }

export function budgetFor(budgets: Budget[], month: string): number | null {
  let found: Budget | null = null
  for (const b of budgets) {
    if (b.month <= month && (!found || b.month > found.month)) found = b
  }
  return found?.amount ?? null
}

/** 이미 이어지고 있는 금액과 같으면 따로 적지 않는다. 그래야 앞 달의 예산을 바꿀 때 함께 바뀐다. */
export function withBudget(budgets: Budget[], { month, amount }: Budget): Budget[] {
  const others = budgets.filter((b) => b.month !== month)
  const next = budgetFor(others, month) === amount ? others : [...others, { month, amount }]
  // 끝낼 예산이 앞에 없는 null은 뜻이 없다. 남겨 두면 예산이 없는데도 정한 것으로 보인다.
  return next.filter(
    (b) => b.amount !== null || next.some((o) => o.month < b.month && o.amount !== null),
  )
}

const monthLabel = (month: string) => `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월`

/** 이 달에 정한 예산이 쓰이는 기간. 뒤에 따로 정한 달이 있으면 그 앞 달까지다. */
export function periodLabel(budgets: Budget[], month: string): string {
  const next = budgets
    .map((b) => b.month)
    .filter((m) => m > month)
    .sort()[0]
  if (!next) return `${monthLabel(month)}부터`
  const last = shiftMonth(next, -1)
  return last === month ? monthLabel(month) : `${monthLabel(month)}부터 ${monthLabel(last)}까지`
}
