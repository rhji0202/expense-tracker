import { useEffect, useState } from 'react'
import { withBudget, type Budget } from './budget'
import { loadBudgets, saveBudgets, StorageReadError } from './storage'

const READ_ERROR =
  '저장된 예산을 읽지 못했어요. 원본을 지키려고 예산 저장을 멈췄어요. 지출은 계속 적을 수 있지만, 백업 파일에는 예산이 들어가지 않아요.'
const WRITE_ERROR =
  '예산을 저장하지 못했어요. 저장 공간이 부족하거나 브라우저가 저장을 막고 있어요.'

type State = { budgets: Budget[]; error: string | null }

function read(): State {
  try {
    return { budgets: loadBudgets(window.localStorage), error: null }
  } catch {
    return { budgets: [], error: READ_ERROR }
  }
}

export function useBudgets() {
  const [state, setState] = useState(read)

  useEffect(() => {
    // 다른 탭에서 바꾼 예산을 바로 반영한다.
    const sync = () => setState(read())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  /** 성공하면 true. 다른 탭의 예산을 덮어쓰지 않도록 저장소에서 다시 읽고 바꾼다. */
  function commit(change: (current: Budget[]) => Budget[]): boolean {
    try {
      const next = change(loadBudgets(window.localStorage))
      saveBudgets(window.localStorage, next)
      setState({ budgets: next, error: null })
      return true
    } catch (e) {
      const error = e instanceof StorageReadError ? READ_ERROR : WRITE_ERROR
      setState((s) => ({ ...s, error }))
      return false
    }
  }

  /** 저장소를 다시 읽어 돌려준다. 읽을 수 없으면 오류를 보여 주고 null. */
  function readStored(): Budget[] | null {
    const next = read()
    setState(next)
    return next.error ? null : next.budgets
  }

  return {
    ...state,
    readStored,
    set: (budget: Budget) => commit((all) => withBudget(all, budget)),
    /** 그사이 다른 탭에서 예산을 정했으면 그대로 둔다. */
    restore: (incoming: Budget[]) => commit((all) => (all.length === 0 ? incoming : all)),
  }
}
