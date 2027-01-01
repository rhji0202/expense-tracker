import { useState } from 'react'

type Props = { month: string; min: string; max: string; onChange: (month: string) => void }

/** 연도를 한 글자씩 치는 동안의 미완성 값은 여기에만 두고, 완성되면 알린다. */
export function MonthInput({ month, min, max, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null)

  function change(text: string) {
    const complete = /^\d{4}-(0[1-9]|1[0-2])$/.test(text) && text >= min && text <= max
    setDraft(complete ? null : text)
    if (complete) onChange(text)
  }

  return (
    <input
      type="month"
      aria-label="볼 달"
      min={min}
      max={max}
      value={draft ?? month}
      onChange={(e) => change(e.target.value)}
      onBlur={() => setDraft(null)}
    />
  )
}
