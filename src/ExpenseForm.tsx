import { useId, useState, type FormEvent } from 'react'
import {
  CATEGORIES,
  formatNumber,
  isValidDate,
  MAX_DATE,
  MAX_MEMO,
  MIN_DATE,
  parseAmount,
  resolveCategory,
  toLocalDate,
  type Expense,
  type ExpenseInput,
} from './expense'

type Props = {
  initial?: Expense
  /**
   * 저장에 성공하면 true. 실패하면 입력한 내용을 그대로 둔다.
   * original은 고치기를 시작할 때의 기록이다.
   */
  onSave: (input: ExpenseInput, original?: Expense) => boolean
  onCancel?: () => void
}

type Errors = Partial<Record<'amount' | 'date' | 'category', string>>

export function ExpenseForm({ initial, onSave, onCancel }: Props) {
  const id = useId()
  const [original] = useState(initial)
  const [amount, setAmount] = useState(initial ? formatNumber(initial.amount) : '')
  // null이면 아직 날짜를 고르지 않은 것. 앱을 밤새 열어 두어도 오늘 날짜가 된다.
  const [pickedDate, setPickedDate] = useState<string | null>(initial?.date ?? null)
  const [category, setCategory] = useState(initial ? resolveCategory(initial.category).id : '')
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const date = pickedDate ?? toLocalDate(new Date())

  // 입력하는 중에 쉼표를 넣으면 커서가 끝으로 튀어 금액이 틀어진다. 입력을 마친 뒤에 넣는다.
  function formatAmount() {
    const parsed = parseAmount(amount)
    if (parsed !== null) setAmount(formatNumber(parsed))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseAmount(amount)
    const found: Errors = {}
    if (parsed === null) found.amount = '1원부터 999,999,999원까지 숫자로 적어 주세요.'
    if (!category) found.category = '분류를 골라 주세요.'
    if (!isValidDate(date)) found.date = '날짜를 골라 주세요.'
    setErrors(found)
    if (parsed === null || Object.keys(found).length > 0) return

    if (onSave({ amount: parsed, date, category, memo: memo.trim() }, original) && !initial) {
      setAmount('')
      setPickedDate(null)
      setCategory('')
      setMemo('')
    }
  }

  const error = (field: keyof Errors) =>
    errors[field] && (
      <p className="field-error" id={`${id}-${field}-error`} role="alert">
        {errors[field]}
      </p>
    )
  const errorProps = (field: keyof Errors) => ({
    'aria-invalid': !!errors[field],
    'aria-describedby': errors[field] ? `${id}-${field}-error` : undefined,
  })

  return (
    <form className="form" onSubmit={submit} noValidate aria-label={initial ? '지출 고치기' : '지출 입력'}>
      <div className="field">
        <label htmlFor={`${id}-amount`}>금액</label>
        <div className="amount-input">
          <input
            id={`${id}-amount`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={formatAmount}
            {...errorProps('amount')}
          />
          <span aria-hidden="true">원</span>
        </div>
        {error('amount')}
      </div>

      <fieldset className="field" {...errorProps('category')}>
        <legend>분류</legend>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <label key={c.id} className="chip">
              <input
                type="radio"
                name={`${id}-category`}
                checked={category === c.id}
                onChange={() => setCategory(c.id)}
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
        {error('category')}
      </fieldset>

      <div className="field">
        <label htmlFor={`${id}-date`}>날짜</label>
        <input
          id={`${id}-date`}
          type="date"
          min={MIN_DATE}
          max={MAX_DATE}
          value={date}
          onChange={(e) => setPickedDate(e.target.value)}
          {...errorProps('date')}
        />
        {error('date')}
      </div>

      <div className="field">
        <label htmlFor={`${id}-memo`}>메모 (선택)</label>
        <input
          id={`${id}-memo`}
          autoComplete="off"
          maxLength={MAX_MEMO}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="secondary" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="primary">
          {initial ? '고친 내용 저장' : '저장'}
        </button>
      </div>
    </form>
  )
}
