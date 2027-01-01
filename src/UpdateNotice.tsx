import { useEffect, useState } from 'react'
import { fetchIsNewVersion } from './update'

type Props = {
  /** 새로고침하면 사라질 내용이 있을 때 묻는다. 계속해도 되면 true. */
  confirmReload: () => boolean
}

export function UpdateNotice({ confirmReload }: Props) {
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // 홈 화면 앱은 닫지 않고 다시 여는 일이 많아서, 화면에 돌아올 때마다 본다.
    const check = () => {
      if (document.visibilityState !== 'visible') return
      // 오프라인이면 조용히 넘어가고 다음에 돌아올 때 다시 본다.
      fetchIsNewVersion().then((isNew) => isNew && setAvailable(true), () => {})
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  async function reload() {
    setBusy(true)
    setFailed(false)
    try {
      // 연결이 없을 때 새로고침하면 쓰던 화면까지 잃는다. 먼저 받아 본다.
      await fetchIsNewVersion()
    } catch {
      setFailed(true)
      setBusy(false)
      return
    }
    // 받는 동안 적은 내용도 지키려고 새로고침 직전에 묻는다.
    if (confirmReload()) window.location.reload()
    else setBusy(false)
  }

  // 알림이 나타날 때 읽어 주려면 aria-live 영역이 먼저 있어야 한다.
  return (
    <div aria-live="polite">
      {available && (
        <div className="update">
          <p>{failed ? '연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' : '새 버전이 있어요.'}</p>
          <button type="button" className="primary" disabled={busy} onClick={reload}>
            새로고침
          </button>
        </div>
      )}
    </div>
  )
}
