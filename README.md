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

[STITCH CI and Cloudflare](https://github.com/dhkang9503/stitch/actions/workflows/ci-deploy.yml)는 PR, `main` 갱신, 수동 실행에서 단위 테스트와 Vite 빌드, Chromium E2E를 실행합니다. `main` 갱신이나 `main`의 수동 실행에서 검증이 통과하면 해당 빌드의 `dist/`를 Workers Static Assets로 배포합니다. 배포 후 목표 주소에서 HTTP 200, 빌드의 진입 파일, 카운트인 이후 게임 진행을 확인합니다. [STITCH 서비스](https://stitch.dhkang9503.workers.dev/)

### PM 최초 설정

1. 대상 Cloudflare 계정의 **Workers & Pages**에서 **`dhkang9503.workers.dev`** 서브도메인을 확인하고 활성화합니다. 계정의 **Account ID**를 확인합니다.
2. Cloudflare에서 배포용 API 토큰을 발급합니다. **Account → Workers Scripts → Edit** 권한과 대상 계정 하나로 범위를 제한합니다. 토큰 발급 및 관리 권한이 있는 Cloudflare 사용자가 필요합니다.
3. GitHub에서 STITCH의 **Settings → Environments → production**을 열고 **Environment secrets**에 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`를 등록합니다. 환경이 아직 없으면 `production`을 만듭니다. STITCH 저장소의 Actions repository secrets에도 같은 이름으로 등록할 수 있습니다. 저장소 관리자 또는 해당 설정을 편집할 수 있는 권한이 필요합니다. [STITCH 배포 환경 설정](https://github.com/dhkang9503/stitch/settings/environments)
4. **Actions → STITCH CI and Cloudflare → Run workflow**에서 `main`을 선택해 첫 배포를 실행합니다. 이후 `main`이 갱신될 때 자동으로 배포합니다. [워크플로 실행 목록](https://github.com/dhkang9503/stitch/actions/workflows/ci-deploy.yml)

Secrets는 배포 명령 단계의 환경 변수로만 전달됩니다. CI의 단위 테스트, 빌드 및 E2E 단계에는 전달되지 않습니다.

로컬에서 인증 없이 배포 구성을 검증할 수 있습니다.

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
