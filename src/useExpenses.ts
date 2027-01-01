import { useEffect, useState } from 'react'
import type { Expense, ExpenseInput } from './expense'
import { loadExpenses, missingFrom, saveExpenses, StorageReadError, toBackup } from './storage'

const READ_ERROR =
  '저장된 기록을 읽지 못했어요. 원본을 지키려고 저장을 멈췄어요. 브라우저 데이터를 지우지 말고 앱을 먼저 고쳐야 해요.'
const WRITE_ERROR =
  '저장하지 못했어요. 저장 공간이 부족하거나 브라우저가 저장을 막고 있어요.'
const MISSING_ERROR = '이 기록은 다른 탭에서 이미 지워졌어요.'

type State = { expenses: Expense[]; error: string | null }

function read(): State {
  try {
    return { expenses: loadExpenses(window.localStorage), error: null }
  } catch {
    return { expenses: [], error: READ_ERROR }
  }
}

/** 고친 칸만 고른다. 그래야 다른 탭에서 고친 나머지 칸을 되돌리지 않는다. */
function changedFields(input: ExpenseInput, original: Expense): Partial<ExpenseInput> {
  const keys = Object.keys(input) as (keyof ExpenseInput)[]
  return Object.fromEntries(keys.filter((k) => input[k] !== original[k]).map((k) => [k, input[k]]))
}

export function useExpenses() {
  const [state, setState] = useState(read)

  useEffect(() => {
    // 다른 탭에서 바꾼 기록을 바로 반영한다.
    const sync = () => setState(read())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  /** 성공하면 true. 저장에 성공한 뒤에만 화면을 바꾼다. */
  function commit(change: (current: Expense[]) => Expense[] | null): boolean {
    try {
      // 다른 탭의 기록을 덮어쓰지 않도록 화면 상태가 아니라 저장소에서 다시 읽는다.
      const current = loadExpenses(window.localStorage)
      const next = change(current)
      if (next === null) {
        setState({ expenses: current, error: MISSING_ERROR })
        return false
      }
      saveExpenses(window.localStorage, next)
      setState({ expenses: next, error: null })
      return true
    } catch (e) {
      const error = e instanceof StorageReadError ? READ_ERROR : WRITE_ERROR
      setState((s) => ({ ...s, error }))
      return false
    }
  }

  /** 저장소를 다시 읽는다. 읽을 수 없으면 오류를 보여 주고 null. 빈 목록으로 여기지 않는다. */
  function readStored(): Expense[] | null {
    try {
      return loadExpenses(window.localStorage)
    } catch {
      setState((s) => ({ ...s, error: READ_ERROR }))
      return null
    }
  }

  /** 백업 파일에 넣을 글자와 건수. */
  function backup(): { text: string; count: number } | null {
    const all = readStored()
    return all && { text: toBackup(all), count: all.length }
  }

  function countMissing(incoming: Expense[]): number | null {
    const all = readStored()
    return all && missingFrom(all, incoming).length
  }

  /** 지금 없는 기록만 더하고, 더한 기록을 돌려준다. 저장하지 못하면 null. */
  function restore(incoming: Expense[]): Expense[] | null {
    let added: Expense[] = []
    const saved = commit((all) => {
      added = missingFrom(all, incoming)
      return [...all, ...added]
    })
    return saved ? added : null
  }

  return {
    ...state,
    backup,
    countMissing,
    restore,
    add: (input: ExpenseInput) =>
      commit((all) => [...all, { ...input, id: crypto.randomUUID(), createdAt: Date.now() }]),
    update: (original: Expense, input: ExpenseInput) =>
      commit((all) =>
        all.some((e) => e.id === original.id)
          ? all.map((e) => 
              e.id === original.id ? { ...e, ...changedFields(input, original) } : e,
            )
          : null,
      ),
    remove: (id: string) => commit((all) => all.filter((e) => e.id !== id)),
  }
}
