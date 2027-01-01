/**
 * iPhone 홈 화면 앱에서는 내려받기가 앱으로 돌아올 수 없는 화면을 띄운다는 보고가 있다
 * (https://bugs.webkit.org/show_bug.cgi?id=290847). 그래서 공유 시트를 먼저 쓴다.
 * 공유 시트를 닫으면 'cancelled'.
 */
export async function shareOrDownload(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
  // title이나 text를 함께 넘기면 글자가 별도 파일로 저장될 수 있어 파일만 넘긴다.
  const data = { files: [file] }
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (e) {
      const name = e instanceof DOMException ? e.name : ''
      if (name === 'AbortError') return 'cancelled'
      // canShare가 true여도 브라우저가 JSON 파일의 공유를 거절할 수 있다. 그때는 내려받는다.
      if (name !== 'NotAllowedError') throw e
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  // 바로 지우면 내려받기가 시작되기 전에 주소가 사라질 수 있다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}
