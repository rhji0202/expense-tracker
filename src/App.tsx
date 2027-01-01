import { useState } from 'react'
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
import { ExpenseForm } from './ExpenseForm'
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
  const { expenses, error, add, update, remove } = useExpenses()
  const [month, setMonth] = useState(() => monthOf(toLocalDate(new Date())))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const shown = expensesInMonth(expenses, month)
  const { total, byCategory } = summarize(shown)

  function changeMonth(next: string) {
    // 월 선택기를 지우면 빈 값이 온다. 그때는 보던 달을 유지한다.
    if (!/^\d{4}-\d{2}$/.test(next) || next < MIN_MONTH || next > MAX_MONTH) return
    setMonth(next)
    setEditingId(null)
    setNotice('')
  }

  function finish(saved: boolean, message: string, input?: ExpenseInput) {
    if (!saved) {
      setNotice('')
      return false
    }
    // 다른 달의 지출을 저장해도 방금 적은 것이 바로 보이게 그 달로 옮긴다.
    if (input) setMonth(monthOf(input.date))
    setNotice(message)
    return true
  }

  function save(input: ExpenseInput) {
    const saved = finish(add(input), `${formatWon(input.amount)}을 저장했어요.`, input)
    if (saved) setEditingId(null)
    return saved
  }

  function saveEdit(id: string, input: ExpenseInput) {
    const saved = finish(update(id, input), '고친 내용을 저장했어요.', input)
    if (saved) setEditingId(null)
    return saved
  }

  function confirmRemove(e: Expense) {
    const name = e.memo || resolveCategory(e.category).label
    if (!window.confirm(`${name} ${formatWon(e.amount)} 기록을 지울까요? 되돌릴 수 없어요.`)) return
    finish(remove(e.id), '기록을 지웠어요.')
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
          <input
            type="month"
            aria-label="볼 달"
            min={MIN_MONTH}
            max={MAX_MONTH}
            value={month}
            onChange={(e) => changeMonth(e.target.value)}
          />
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
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="notice" role="status">
        {notice}
      </p>

      <ExpenseForm onSave={save} />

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
                <li key={e.id} className="editing">
                  <ExpenseForm
                    initial={e}
                    onSave={(input) => saveEdit(e.id, input)}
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
                    <button type="button" onClick={() => setEditingId(e.id)}>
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
    </main>
  )
}
