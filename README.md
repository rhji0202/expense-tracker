# 지출 기록 앱

내가 쓴 돈을 휴대폰에서 바로 적고, 월별 합계를 확인하는 웹앱입니다.

- [제품 문서](docs/PRODUCT.md): 목표와 완료 기준
- [설계](docs/DESIGN.md): 구조, 저장 형식, 결정한 이유, 화면 원칙
- [보안](docs/SECURITY.md): 위협 모델과 개발할 때 지킬 것

## 실행

Node.js 22 이상이 필요합니다.

```sh
npm ci
npm run dev      # 개발 서버
npm run verify   # 린트, 단위 테스트, 빌드, 브라우저 테스트
```

브라우저 테스트를 처음 돌릴 때는 `npx playwright install chromium`을 먼저 실행합니다.

## 배포

`main`에 병합하면 확인을 통과한 뒤 GitHub Pages에 배포됩니다.
처음 한 번은 저장소의 Settings > Pages에서 Source를 **GitHub Actions**로 바꿔야 합니다.
