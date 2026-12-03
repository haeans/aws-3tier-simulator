# 테스트 작성 안내 (tests/ 폴더를 다룰 때 읽힘)

- 화면 조작은 `page.mouse`로 실제 마우스처럼. 준비·확인은 `page.evaluate`로 앱 전역(state, addNode 등).
- 공통 도구는 `helpers.js`: `openApp`, `drag`·`dragWorld`, `paletteDrop`, `buildValidArch`(정상 구성), `connect`, `verdict`, `moveNode`.
  - `buildValidArch`의 NAT는 AZ A에만 있어 "NAT를 AZ마다" 제안(제안 12)이 기본으로 뜬다.
- `regression.spec.js`는 판정·제안·시뮬레이션 결과 기준선. 결과를 일부러 바꿀 때만 `npx playwright test regression --update-snapshots`, 그 뒤 바뀐 줄이 의도한 것뿐인지 diff로 확인.
- 애니메이션은 실제 시간을 기다리지 말고 시각을 넘겨 그려서 확인한다 (예: `simDrawDots(t)`).

## spec 파일

| 파일 | 다루는 것 |
|---|---|
| placement | 배치·영역·겹침·스냅·크기 조절·저장·화면 이동 |
| edges | 연결점 끌기·손잡이·경로 회피·강조 |
| validation | 판정·제안·흐름 점·결과 클릭 |
| simulation | 성능 시뮬레이션 계산·탭·사용률 막대 |
| mission | 단계별 미션, 학습 패널 |
| problem | 면접식 설계 문제 |
| roles | EC2 역할·내부 Load Balancer |
| serverless | 서버리스 |
| migration | MGN·DMS |
| hybrid | IDC·VPN/Direct Connect |
| cost | 비용 |
| settings | 서버·DB 크기·Auto Scaling 설정 |
| network | 라우팅 테이블·보안 그룹 |
| facts | 네트워크 사실 계산기 (factsDiff 결과는 test-results/facts-diff.json) |
| compare | 구성 두 개 비교 |
| regression | 기준선 스냅샷 |
| baseline-v1 | v1 판정 기준선 (52-2 비교 뒤 지움) |
| visual | 캔버스 화면 기준선 (icons/ 없으면 건너뜀) |

## 함정

- commit 뒤에는 state의 객체가 바뀐다. 기대값은 동작 전에 숫자로 저장해 둔다.
- `.area-public` 같은 선택자는 팔레트와도 겹친다. 캔버스 요소는 `#area-layer` 아래에서 찾는다.
- 아래 결과 패널 높이가 바뀌면 캔버스가 줄어 클릭 좌표가 가려진다 (탭 높이 24px 유지 이유).

## scratchpad에서 화면 확인 (사용자 테스트 항목을 먼저 해 볼 때)

- 설정: `testDir: __dirname`, `require('C:/mzc/ai-foundation/aws-3tier-simulator/node_modules/@playwright/test')`, `channel: 'msedge'`. `testDir`을 `process.env.TEMP`로 두면 EPERM이 난다.
- 실행: `npx playwright test --config=<그 설정>`
