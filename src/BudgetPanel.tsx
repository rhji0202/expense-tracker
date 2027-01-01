import { useId, useState, type FormEvent } from 'react'
import { budgetFor, periodLabel, type Budget } from './budget'
import { AMOUNT_ERROR, formatNumber, formatWon, parseAmount } from './expense'

type Props = {
  budgets: Budget[]
  /** 보고 있는 달. YYYY-MM */
  month: string
  /** 그 달에 쓴 돈 */
  spent: number
  /** 저장에 성공하면 true. 실패하면 입력한 내용을 그대로 둔다. */
  onSave: (budget: Budget) => boolean
  /** 저장하지 않은 입력이 생기거나 없어질 때 알린다. */
  onDirty: (dirty: boolean) => void
}

export function BudgetPanel({ budgets, month, spent, onSave, onDirty }: Props) {
  const id = useId()
  // 적는 중에 보는 달이 바뀌어도, 적기 시작한 달의 예산으로 저장한다.
  const [editing, setEditing] = useState<{ month: string; text: string } | null>(null)
  const [error, setError] = useState('')

  function open() {
    const amount = budgetFor(budgets, month)
    setEditing({ month, text: amount === null ? '' : formatNumber(amount) })
  }

  function close() {
    setEditing(null)
    setError('')
    onDirty(false)
  }

  if (!editing) {
    const budget = budgetFor(budgets, month)
    if (budget === null) {
      return (
        <div className="budget">
          <button type="button" onClick={open}>
            예산 정하기
          </button>
        </div>
      )
    }
    const left = budget - spent
    return (
      <div className="budget">
        <div className="budget-row">
          <div data-testid="budget">
            <p className={left < 0 ? 'budget-left over' : 'budget-left'}>
              {left < 0 ? `${formatWon(-left)} 더 썼어요` : `${formatWon(left)} 남았어요`}
            </p>
            <p className="budget-total">예산 {formatWon(budget)}</p>
          </div>
          <button type="button" onClick={open}>
            예산 바꾸기
          </button>
        </div>
        <span className="bar" aria-hidden="true">
          <span style={{ width: `${Math.min(spent / budget, 1) * 100}%` }} />
        </span>
      </div>
    )
  }

  const target = editing.month

  function submit(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(editing!.text)
    setError(amount === null ? AMOUNT_ERROR : '')
    if (amount !== null && onSave({ month: target, amount })) close()
  }

  return (
    <form className="form budget-form" onSubmit={submit} noValidate aria-label="예산 정하기">
      <div className="field">
        <label htmlFor={id}>{periodLabel(budgets, target)} 한 달 예산</label>
        <div className="amount-input">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            autoFocus
            value={editing.text}
            onChange={(e) => {
              setEditing({ month: target, text: e.target.value })
              onDirty(true)
            }}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          <span aria-hidden="true">원</span>
        </div>
        {error && (
          <p className="field-error" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="secondary" onClick={close}>
          취소
        </button>
        {budgetFor(budgets, target) !== null && (
          <button
            type="button"
            className="secondary"
            onClick={() => onSave({ month: target, amount: null }) && close()}
          >
            예산 없애기
          </button>
        )}
        <button type="submit" className="primary">
          예산 저장
        </button>
      </div>
    </form>
  )
}
