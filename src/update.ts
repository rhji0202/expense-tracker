/** 빌드할 때마다 내용에 따라 이름이 바뀌는 파일들. 이름이 다르면 다른 버전이다. */
function assets(page: Document): string[] {
  return [...page.querySelectorAll('script[src], link[rel="stylesheet"]')].map(
    (el) => el.getAttribute('src') ?? el.getAttribute('href') ?? '',
  )
}

/**
 * 서버에서 지금 페이지를 새로 받아 배포된 버전이 다른지 본다. 받지 못하면 예외를 던진다.
 *
 * cache: 'reload'는 브라우저에 남은 옛 페이지를 쓰지 않고, 받은 페이지로 바꿔 둔다.
 * 그래서 이 뒤의 새로고침이나 다음 실행이 옛 화면을 다시 열지 않는다.
 */
export async function fetchIsNewVersion(): Promise<boolean> {
  const response = await fetch(window.location.href, {
    cache: 'reload',
    credentials: 'omit',
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const latest = new DOMParser().parseFromString(await response.text(), 'text/html')
  const running = new Set(assets(document))
  return assets(latest).some((name) => !running.has(name))
}
