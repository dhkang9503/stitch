# STITCH · Rhythm Embroidery

**DraftLabs Studio · v0.1.0-poc**

STITCH는 박자에 맞춰 천에 바늘을 꽂고 실을 당기는 모바일 우선 웹 리듬게임입니다. 오리지널 곡 **Afterlight**의 16마디 동안 자수를 놓아 **Celestial Whale**을 완성합니다.

## 실행

Node.js 22.12 이상이 필요합니다. 개발 환경에서는 Node.js 24를 사용했습니다.

```sh
npm ci
npm run dev
```

Vite가 표시하는 주소에서 **Play**를 누릅니다. 네 박을 들은 뒤 천 어디서든 화면을 **Tap**합니다. 손을 뗐다가 다음 박에 화살표 방향으로 **Swipe**합니다. 데스크톱에서는 마우스 또는 Space와 방향키를 사용할 수 있습니다. **Settings**에서 음소거와 타이밍 오프셋을 조정할 수 있습니다.

## 테스트

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

시스템 Chromium을 사용할 때는 `STITCH_CHROMIUM_PATH=/path/to/chromium`을 지정합니다. 스크린샷을 갱신하려면 `STITCH_SCREENSHOTS=1 npm run test:e2e`를 실행합니다.

## Cloudflare Workers

Vite 빌드가 생성한 `dist/`를 Workers Static Assets로 배포합니다. 배포용 Worker는 `wrangler.jsonc`에서 설정합니다. 먼저 권한이 있는 Cloudflare 계정에서 Workers와 `workers.dev` 서브도메인을 준비합니다. 로컬 OAuth 또는 CI의 `CLOUDFLARE_API_TOKEN`과 `CLOUDFLARE_ACCOUNT_ID`로 인증합니다. 토큰에는 배포 대상 계정의 Workers Scripts 편집 권한이 필요합니다.

```sh
npx wrangler login
npx wrangler whoami
npm run deploy
```

CI에서는 OAuth 단계 대신 환경 변수로 인증합니다. 동일 계정에 이름이 `stitch`인 Worker가 있으면 배포 전에 `wrangler.jsonc`의 이름과 대상 계정을 확인합니다. 배포가 끝나면 Wrangler가 출력한 URL에서 첫 플레이를 확인합니다.

인증 없이 배포 파일을 확인할 수 있습니다.

```sh
npm run build
npx wrangler deploy --dry-run
```

## 문서 및 화면

- [아키텍처](docs/architecture.md)
- [게임 규칙과 판정 설정](docs/game-rules.md)
- [검증 결과와 실기기 확인 항목](docs/verification.md)
- 데스크톱 · [HOME](docs/screenshots/home-desktop.png) · [PLAY](docs/screenshots/play-desktop.png) · [RESULT](docs/screenshots/result-desktop.png)
- 모바일 · [HOME](docs/screenshots/home-mobile.png) · [PLAY](docs/screenshots/play-mobile.png) · [RESULT](docs/screenshots/result-mobile.png)

음악과 효과음은 Web Audio로 합성하며, 도안과 천 질감은 Canvas 2D로 그립니다. 로컬로 번들한 DM Sans와 Fraunces는 [각 글꼴의 OFL 라이선스](public/licenses)로 배포합니다.
