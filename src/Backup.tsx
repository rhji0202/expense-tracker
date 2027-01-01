import { useRef, useState, type ChangeEvent } from 'react'
import { toLocalDate } from './expense'
import { shareOrDownload } from './shareOrDownload'
import { parseBackup, toBackup, type BackupData } from './storage'

/** 기록은 한 건에 200바이트쯤이다. 동영상 같은 파일을 골라 앱이 멈추는 것을 막는다. */
const MAX_FILE_BYTES = 10_000_000

type Props = {
  /** 아래 둘은 저장된 기록을 읽을 수 없으면 null. 오류는 화면 위에 나온다. */
  collect: () => BackupData | null
  findMissing: (incoming: BackupData) => BackupData | null
  onRestore: (missing: BackupData) => void
  onNotice: (message: string) => void
}

/** "기록 2건과 예산"처럼 적는다. 둘 다 없으면 빈 글자다. */
export function describe({ expenses, budgets }: BackupData): string {
  const parts = []
  if (expenses.length > 0) parts.push(`기록 ${expenses.length}건`)
  if (budgets.length > 0) parts.push('예산')
  return parts.join('과 ')
}

export function Backup({ collect, findMissing, onRestore, onNotice }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  async function exportFile() {
    setError('')
    const data = collect()
    if (!data) return onNotice('')
    const what = describe(data)
    if (!what) return setError('백업할 기록이 아직 없어요.')
    const name = `expense-backup-${toLocalDate(new Date())}.json`
    try {
      const result = await shareOrDownload(new File([toBackup(data)], name, { type: 'application/json' }))
      if (result === 'shared') onNotice(`${what}을 백업 파일로 내보냈어요.`)
      if (result === 'downloaded') onNotice(`${what}을 백업 파일로 내려받아요.`)
    } catch {
      setError('백업 파일을 내보내지 못했어요. 다시 눌러 주세요.')
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    setError('')
    if (!file) return
    let incoming: BackupData
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('too large')
      incoming = parseBackup(await file.text())
    } catch {
      return setError('이 앱의 백업 파일이 아니거나 내용이 손상됐어요. 지금 기록은 그대로예요.')
    } finally {
      // 비워야 같은 파일을 다시 골라도 change 이벤트가 온다.
      input.value = ''
    }
    const missing = findMissing(incoming)
    if (!missing) return onNotice('')
    const what = describe(missing)
    if (!what) return onNotice('백업 파일의 기록이 이미 모두 있어요.')
    const question = `백업 파일에서 지금 없는 ${what}을 더할까요? 지금 있는 것은 바꾸지 않아요.`
    if (window.confirm(question)) onRestore(missing)
  }

  return (
    <section className="backup" aria-labelledby="backup">
      <h2 id="backup">백업</h2>
      <p>
        기록은 이 브라우저에만 있어요. 가끔 파일로 저장해 두면 기록이 지워져도 되살릴 수 있어요. 파일은
        암호화되지 않으니 나만 보는 곳에 두세요.
      </p>
      <div className="form-actions">
        <button type="button" className="secondary" onClick={exportFile}>
          파일로 백업
        </button>
        <button type="button" className="secondary" onClick={() => fileInput.current?.click()}>
          백업 불러오기
        </button>
      </div>
      {/* iPhone은 accept에 적은 형식을 못 알아보면 파일을 고를 수 없게 한다. 그래서 고른 뒤 내용으로 검사한다. */}
      <input ref={fileInput} type="file" hidden aria-label="백업 파일" onChange={importFile} />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
