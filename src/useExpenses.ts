import { useEffect, useState } from 'react'
import type { Expense, ExpenseInput } from './expense'
import { loadExpenses, saveExpenses, StorageReadError } from './storage'

const READ_ERROR =
  '저장된 기록을 읽지 못했어요. 원본을 덮어쓰지 않도록 저장을 멈췄어요. 새로고침해 보세요.'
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

  return {
    ...state,
    add: (input: ExpenseInput) =>
      commit((all) => [...all, { ...input, id: crypto.randomUUID(), createdAt: Date.now() }]),
    update: (id: string, input: ExpenseInput) =>
      commit((all) =>
        all.some((e) => e.id === id)
          ? all.map((e) => (e.id === id ? { ...e, ...input } : e))
          : null,
      ),
    remove: (id: string) => commit((all) => all.filter((e) => e.id !== id)),
  }
}
