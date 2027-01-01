import { useRef, useState } from 'react'
import {
  expensesInMonth,
  formatWon,
  MAX_DATE,
  MIN_DATE,
  monthOf,
  resolveCategory,
  shiftMonth,
  summarize,
  toLocalDate,
  type Expense,
  type ExpenseInput,
} from './expense'
import { Backup, describe } from './Backup'
import { periodLabel, type Budget } from './budget'
import { BudgetPanel } from './BudgetPanel'
import { ExpenseForm } from './ExpenseForm'
import { MonthInput } from './MonthInput'
import { UpdateNotice } from './UpdateNotice'
import { missingFrom, type BackupData } from './storage'
import { useBudgets } from './useBudgets'
import { useExpenses } from './useExpenses'

const MIN_MONTH = monthOf(MIN_DATE)
const MAX_MONTH = monthOf(MAX_DATE)

const dayLabel = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  timeZone: 'UTC',
})

export function App() {
  const { expenses, error, add, update, remove, readStored, restore } = useExpenses()
  const budget = useBudgets()
  const [month, setMonth] = useState(() => monthOf(toLocalDate(new Date())))
  const [editingId, setEditingId] = useState<string | null>(null)
  const editDirty = useRef(false)
  const newDirty = useRef(false)
  const budgetDirty = useRef(false)
  const [notice, setNotice] = useState('')

  const shown = expensesInMonth(expenses, month)
  const { total, byCategory } = summarize(shown)

  /** 고치던 내용이 있으면 버려도 되는지 묻는다. 계속해도 되면 true. */
  function leaveEdit(): boolean {
    if (editingId && editDirty.current && !window.confirm('고치던 내용을 버릴까요?')) return false
    setEditingId(null)
    return true
  }

  function confirmReload(): boolean {
    const unsaved =
      newDirty.current || budgetDirty.current || (editingId !== null && editDirty.current)
    return !unsaved || window.confirm('저장하지 않은 내용이 사라져요. 그래도 새로고침할까요?')
  }

  function startEdit(id: string) {
    if (!leaveEdit()) return
    editDirty.current = false
    setEditingId(id)
  }

  function changeMonth(next: string) {
    if (next === month || !leaveEdit()) return
    setMonth(next)
    setNotice('')
  }

  function save(input: ExpenseInput) {
    if (!add(input)) {
      setNotice('')
      return false
    }
    newDirty.current = false
    const saved = monthOf(input.date)
    const elsewhere = saved !== month
    // 다른 달의 지출도 바로 보이게 그 달로 옮긴다. 고치는 중이면 그 내용을 지키려고 그대로 둔다.
    if (elsewhere && !editingId) setMonth(saved)
    const where = elsewhere ? `${saved.replace('-', '년 ')}월에 ` : ''
    setNotice(`${where}${formatWon(input.amount)}을 저장했어요.`)
    return true
  }

  function saveEdit(original: Expense, input: ExpenseInput) {
    if (!update(original, input)) {
      setNotice('')
      return false
    }
    setMonth(monthOf(input.date))
    setEditingId(null)
    setNotice('고친 내용을 저장했어요.')
    return true
  }

  function saveBudget(next: Budget) {
    if (!budget.set(next)) {
      setNotice('')
      return false
    }
    const period = periodLabel(budget.budgets, next.month)
    setNotice(
      next.amount === null
        ? `${period} 예산을 없앴어요.`
        : `${period} 한 달 예산은 ${formatWon(next.amount)}이에요.`,
    )
    return true
  }

  function confirmRemove(e: Expense) {
    const name = e.memo || resolveCategory(e.category).label
    if (!window.confirm(`${name} ${formatWon(e.amount)} 기록을 지울까요? 되돌릴 수 없어요.`)) return
    setNotice(remove(e.id) ? '기록을 지웠어요.' : '')
  }

  /** 백업 단추는 맨 아래에 있고 안내는 맨 위에 있어서, 안내가 보이게 올린다. */
  function announce(message: string) {
    setNotice(message)
    window.scrollTo(0, 0)
  }

  function collectBackup(): BackupData | null {
    const all = readStored()
    // 예산만 읽지 못하면 지출이라도 백업하게 한다. 예산이 빠진다는 안내는 화면 위에 나온다.
    return all && { expenses: all, budgets: budget.readStored() ?? [] }
  }

  /** 예산은 지금 하나도 없을 때만 되살린다. 일부만 더하면 지금 이어지는 예산이 달라진다. */
  function findMissing(incoming: BackupData): BackupData | null {
    const all = readStored()
    if (!all) return null
    const noBudget = budget.readStored()?.length === 0
    return {
      expenses: missingFrom(all, incoming.expenses),
      budgets: noBudget ? incoming.budgets : [],
    }
  }

  function restoreBackup(missing: BackupData) {
    if (missing.budgets.length > 0 && !budget.restore(missing.budgets)) return announce('')
    const added = restore(missing.expenses)
    if (!added) return announce('')
    // 되살린 기록이 이 달에 없으면 가장 최근 기록이 있는 달을 보여 준다.
    const months = added.map((e) => monthOf(e.date)).sort()
    if (months.length > 0 && !months.includes(month) && !editingId) setMonth(months.at(-1)!)
    announce(`${describe({ ...missing, expenses: added })}을 되살렸어요.`)
  }

  return (
    <main>
      <h1 className="visually-hidden">지출 기록</h1>

      <header className="summary">
        <div className="month-nav">
          <button
            type="button"
            aria-label="이전 달"
            disabled={month <= MIN_MONTH}
            onClick={() => changeMonth(shiftMonth(month, -1))}
          >
            ‹
          </button>
          <MonthInput month={month} min={MIN_MONTH} max={MAX_MONTH} onChange={changeMonth} />
          <button
            type="button"
            aria-label="다음 달"
            disabled={month >= MAX_MONTH}
            onClick={() => changeMonth(shiftMonth(month, 1))}
          >
            ›
          </button>
        </div>
        <p className="total" data-testid="total">
          {formatWon(total)}
        </p>
        <BudgetPanel
          budgets={budget.budgets}
          month={month}
          spent={total}
          onSave={saveBudget}
          onDirty={(dirty) => (budgetDirty.current = dirty)}
        />
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {budget.error && (
        <p className="error" role="alert">
          {budget.error}
        </p>
      )}
      <p className="notice" role="status">
        {notice}
      </p>

      <div onChange={() => (newDirty.current = true)}>
        <ExpenseForm onSave={save} />
      </div>

      {byCategory.length > 0 && (
        <section aria-labelledby="by-category">
          <h2 id="by-category">분류별 합계</h2>
          <ul className="breakdown">
            {byCategory.map((c) => (
              <li key={c.id}>
                <span>{c.label}</span>
                <span className="money">{formatWon(c.amount)}</span>
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${(c.amount / total) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="list">
        <h2 id="list">
          지출 목록 <span className="count">{shown.length}건</span>
        </h2>
        {shown.length === 0 ? (
          <p className="empty">이 달에 적은 지출이 없어요.</p>
        ) : (
          <ul className="list">
            {shown.map((e) =>
              e.id === editingId ? (
                <li key={e.id} className="editing" onChange={() => (editDirty.current = true)}>
                  <ExpenseForm
                    initial={e}
                    onSave={(input, original) => saveEdit(original ?? e, input)}
                    onCancel={() => setEditingId(null)}
                  />
                </li>
              ) : (
                <li key={e.id}>
                  <div className="entry">
                    <div>
                      <p className="entry-title">{e.memo || resolveCategory(e.category).label}</p>
                      <p className="entry-meta">
                        {dayLabel.format(new Date(`${e.date}T00:00:00Z`))}
                        {e.memo && ` · ${resolveCategory(e.category).label}`}
                      </p>
                    </div>
                    <p className="money">{formatWon(e.amount)}</p>
                  </div>
                  <div className="entry-actions">
                    <button type="button" onClick={() => startEdit(e.id)}>
                      고치기
                    </button>
                    <button type="button" className="danger" onClick={() => confirmRemove(e)}>
                      지우기
                    </button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      <Backup
        collect={collectBackup}
        findMissing={findMissing}
        onRestore={restoreBackup}
        onNotice={announce}
      />

      <UpdateNotice confirmReload={confirmReload} />
    </main>
  )
}
