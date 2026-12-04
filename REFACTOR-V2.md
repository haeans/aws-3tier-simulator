# v2 재구성 계획 — 확실한 판정, 중간 깊이

작성: 2026-12-03 · v1.71.0 기준 · ROADMAP 52번

> **작업자(AI 포함)에게:** 단계마다 superpowers:executing-plans로 이 문서의 체크박스를 따라간다.
> CLAUDE.md가 이 문서보다 우선이다 (한 단계씩, 사용자 확인, 커밋·PR 승인). 다른 점이 있으면 사용자에게 알린다.

**목표:** 판정·흐름·장애·채점이 "네트워크 사실 계산기" 하나를 보게 바꾸고, 그림만 보고 답이 하나인 것만 판정한다.

**구조:** 그림(state) → `computeFacts(s)`(js/rules/facts.js) → 판정 · 흐름 점 · 장애 · 미션/문제 채점.
트레이드오프는 판정하지 않고 "생각해 볼 점"(질문)으로 보여 준다. 디자인은 AWS 공식 아키텍처 다이어그램 관례(시각 스타일만).

**기술:** 기존 그대로 — 일반 `<script>`, 외부 라이브러리 없음, `// @ts-check`, Playwright(Edge), ESLint + tsc.

**관점:** AWS 본사 리뷰어(근거가 확실한가, 인증처럼 오해받지 않는가) + AWS를 아는 개발자(구조가 단순하고 오래가는가).


## 확정한 결정 (2026-12-03 사용자: "전부 추천 방안으로")

| # | 결정 | 내용 |
|---|---|---|
| 1 | 성능 시뮬레이션 | 숫자(초당 요청·사용률) 없앰. **장애 생존 + 병목 위치**만. 흐름 점 애니메이션은 유지 |
| 2 | 비용 | 금액 없앰. **비용이 드는 곳**(NAT 시간·데이터, Multi-AZ 등)만 + AWS Pricing Calculator 링크 |
| 3 | 서버·DB 크기, Auto Scaling 설정 | 없앰 |
| 4 | 시점 | 지금(SQS·SNS 전에) |
| 5 | 생각해 볼 점 | 결과 패널, 오류·경고 아래에 질문 형태 |
| 6 | "정상" 문구 | "필수 조건 충족"으로 |
| 7 | EC2 역할 | 사용자가 정함 (처음에만 짐작해서 채움, 판정은 정한 값 기준) |
| 8 | 판정 26 "요청 방향"(X등급) | 삭제 → 생각해 볼 점 |
| 9 | 남은 계획 | 네트워크 ③ 삭제, 멀티 리전은 DR 4전략 비교로 축소, 보안은 범위 제한 |
| 10 | 순서 | 엔진(52-1~52-4) → 디자인(52-5) |
| 11 | 박스 크기 | 아이콘 크기에 맞춰 선이 아이콘에 닿게 (테스트 좌표 수정 동반) |
| 12 | AWS Cloud 틀 | 그림 |
| 13 | 저장 호환 | 기존 저장 구성이 열려야 함 (없앤 칸은 읽고 무시) |
| 14 | 버전 | v2 재구성 시작(52-0)이 2.0.0. 이후 변경마다 가운데 숫자만 올린다 (2.1.0, 2.2.0, …, 2.12.0). 끝 숫자는 0 (2026-12-03 사용자) |
| 15 | 개발 도구 | 디자인 갤러리 `dev/gallery.html` 커밋. fast-check는 52-1에서 필요하면 승인 요청 |


## 전체 규칙 (모든 단계에 적용)

- **판정 범위:** 그림만 보고 답이 하나인 것 — 인터넷에서 닿는가, 밖으로 나갈 수 있는가, A→B 요청이 가는가, AZ 하나가 꺼져도 경로가 사는가, 필수 짝(VPN = 고객 게이트웨이 + VGW 등), 서브넷·AZ 개수.
  판정하지 않음 — 크기·처리량·정확한 금액·IAM 정책·튜닝값.
- **등급:** 오류 = 공식 문서상 동작 안 함(A) / 경고 = Security Hub·Config 지적(B) / 생각해 볼 점 = Well-Architected 질문(C) / 근거 없음(X) = 만들지 않음.
- **화면 문구는 핵심만** (CLAUDE.md): 한 항목 1문장(최대 2문장), "무엇 + 어떻게". 근거·예외·숫자는 "자세히"로 접는다. 다 적으려 하지 않는다.
- 예시 값(포트·CIDR)은 "예시"라고 표시한다 (판정에 쓰지 않음).
- **코드 주석은 아주 최소한** (CLAUDE.md): "왜"와 근거 ID(`// 근거: NET-01`)만 한 줄. 다시 쓰는 파일은 번호·이력·설명 주석을 걷어낸다. JSDoc은 tsc 타입 검사에 필요한 곳만.
- `computeFacts`는 구성을 인자로 받는다 (전역 `state` 직접 읽기 금지, R3 원칙). js/rules/는 js/ui/에 기대지 않는다 (R2).
- 브랜치는 `refactor/52-v2` 하나. 단계마다: 구현 → `npm run lint`·`npm test` → Playwright로 먼저 해 보기 → 사용자 테스트 2~4개 → 확인 → 커밋·PR(승인).


## 확인할 곳 (Review Focus)

1. **기존 저장 구성:** 크기·Auto Scaling 설정이 든 저장 파일·localStorage를 열어도 오류 없이 열리고, 없앤 칸은 무시된다 (52-4).
2. **반쯤 그린 구성:** IGW만 있고 VPC 없음, 서브넷 밖 박스, 선 없는 박스 — 사실 계산기가 예외 없이 "닿지 않음"을 돌려준다 (52-1).
3. **고리 모양 연결:** A–B–C–A처럼 선이 돌아오는 구성에서 탐색이 끝난다 (52-1).
4. **IDC·서버리스처럼 VPC 밖 경로:** 온프레미스(VPN/DX), API Gateway→Lambda(VPC 밖) 경로도 사실 계산기가 닿음으로 본다 (52-1).
5. **진행 중이던 미션·문제:** 저장된 미션 진행 상태가 새 채점에서도 유지된다 (52-3).


## 단계 개요

| 단계 | 내용 | 화면 변화 | 버전 |
|---|---|---|---|
| 52-0 준비 | 기준선 고정, 디자인 갤러리, 판정·제안 분류표, criteria/network.md | 없음 | 2.0.0 |
| 52-1 사실 계산기 | `computeFacts` + 기존 판정과 나란히 비교한 차이 목록 | 없음 | 2.1.0 |
| 52-2a 판정 이전 | 판정을 사실 위로, "필수 조건 충족", 문구 다듬기 | 결과 패널 | 2.2.0 |
| 52-2b 제안·생각 | 제안을 사실 위로, 생각해 볼 점, 역할 짐작값 | 결과 패널 | 2.3.0 |
| 52-3a 흐름·채점 | 흐름 점 = 사실 경로, 문제 = 사실 채점 | 결과 패널·학습 패널 | 2.4.0 |
| 52-3b 장애 탭 | 장애 = 끄고 다시 계산, 병목 = 예비 없는 박스, 숫자 시뮬레이션 제거 | 시뮬레이션 탭 | 2.5.0 |
| 52-4 숫자 정리 | 성능 숫자·금액·크기 설정 제거, 비용 요인, 저장 호환 | 결과 패널·설명 패널 | 2.6.0 |
| 52-5 디자인 | AWS 다이어그램 스타일, 박스 = 아이콘 크기, AWS Cloud 틀 | 전체 | 2.7.0 |
| 이후 | 53 SQS·SNS → 54 보안(범위 제한) → 55 DR 4전략 비교 → 56 완성본 다듬기 | 기능별 | — |

52-2 이후 단계의 세부 작업은 **그 단계를 시작할 때** 이 문서에 추가한다 (앞 단계의 차이 목록·분류표를 봐야 정할 수 있음).


---

## 52-0 준비

### Task 0-1: 판정·제안 분류표와 근거 정리

**Files:**
- Create: `criteria/network.md` — 사실 계산기 규칙과 근거 (AWS VPC 공식 문서): 퍼블릭 서브넷 = IGW 경로, 프라이빗 → NAT 경로, 라우팅은 가장 긴 접두사 우선, 보안 그룹은 응답 자동 허용(stateful), NACL은 다루지 않음(기본 NACL 전부 허용), 게이트웨이 엔드포인트(S3·DynamoDB)는 라우팅 경로, 인터페이스 엔드포인트는 서브넷 안 ENI
- Modify: `REFACTOR-V2.md` — 아래 [분류표]를 채운다

- [x] **Step 1:** AWS 공식 문서 조사 (WebSearch·WebFetch, 기존 승인 범위). 항목마다 근거 ID(`NET-01`…)·URL·확인 날짜
- [x] **Step 2:** 판정 1~27·P1, 제안 1~26을 하나씩 읽고 분류: **사실**(사실 계산기로 옮김) / **생각**(생각해 볼 점) / **삭제**(X등급·숫자 기반)
- [x] **Step 3:** 사용자 승인 (AskUserQuestion: 애매한 항목만 추천안과 함께)

### Task 0-2: 기준선 고정

**Files:**
- Create: `tests/baseline-v1.spec.js` — 모든 예시(`EXAMPLES`의 key 전부, 'fix'는 고정 seed 3개)에 대해 `{status, issues, praises, sug}`를 JSON 스냅샷으로 저장
- Create: `tests/visual.spec.js` — 예시 'basic'·'ha'·'hybrid'·'serverless' 캔버스 스크린샷 (`toHaveScreenshot`, 기준선)

- [x] **Step 1:** spec 작성 → `npx playwright test baseline-v1 visual --update-snapshots`
- [x] **Step 2:** 다시 실행해서 통과 확인 (`npx playwright test baseline-v1 visual` → PASS)
- 52-2에서 판정이 바뀌면 `baseline-v1`은 "v1과 무엇이 달라졌나" 비교용으로만 쓰고 지운다

### Task 0-3: 디자인 갤러리

**Files:**
- Create: `dev/gallery.html`(index.html#gallery로 이동) + `dev/gallery.js`(그 주소에서만 main.js가 불러옴, 저장 안 함) — index.html과 같은 스크립트 순서로 앱 js를 불러와, 한 페이지에 늘어놓는다: 서비스 박스 전부(SERVICES 순서), 영역 종류 전부, 선 종류 전부(`edgeInfo`의 kind별), 판정 표시(오류·경고·제안), 시뮬레이션 상태색, 역할 이름표
- 사용자 실행 파일이 아님 (README 개발자용에 한 줄)

- [x] **Step 1:** 갤러리 작성 → 브라우저 패널 탭으로 열어 콘솔 오류 0 확인
- [x] **Step 2:** `/ship` (2.0.0) → 사용자 확인 → 커밋·PR (승인)

---

## 52-1 사실 계산기

**Files:**
- Create: `js/rules/facts.js` (`// @ts-check`, index.html에서 `js/rules/network.js` 바로 뒤)
- Create: `tests/facts.spec.js`
- Modify: `index.html`, `dev/gallery.html` (스크립트 한 줄), GUIDE.md 2장(파일 구조)

**Interfaces (Produces):**
```js
/** @typedef {'public'|'private'|'isolated'} SubnetReach  // IGW 경로 / NAT 경로 / 둘 다 없음 */
/** @typedef {{
 *   subnetReach: Map<string, SubnetReach>,   // 서브넷 영역 id → 바깥과 닿는 정도
 *   internetIn: Set<string>,                 // 인터넷(사용자)에서 요청이 닿는 박스 id
 *   internetOut: Set<string>,                // 스스로 인터넷으로 나갈 수 있는 박스 id
 *   reach: (fromId: string, toId: string) => boolean,   // 요청이 from에서 to로 가는가
 *   path: (fromId: string, toId: string) => string[] | null,   // 그 경로의 연결선 id 목록 (흐름 점용)
 *   down: Set<string>,                       // 이 계산에서 꺼진 박스 id
 * }} Facts */
function computeFacts(s = state, down = new Set()) { /* Facts */ }
function factsWithoutAz(azId, s = state) { /* Facts — 그 AZ 안 박스를 down에 넣고 다시 계산 */ }
function factsDiff(s = state) { /* {rule, v1, facts}[] — 52-1 비교용, 52-2에서 삭제 */ }
```
- **Consumes:** `buildContext(true, s)`, `edgeInfoIn(ed, s)`, `azOf`, `zoneOf` (js/rules/context.js), `SUBNET_TYPES`, `APP_TYPES`, `USER_TYPES`
- 탐색은 연결선을 따라 가되 박스 위치가 막으면 끊는다: 퍼블릭이 아닌 서브넷의 박스는 인터넷 쪽(IGW)과 직접 닿지 않음, NAT는 나가는 방향만, Route 53·WAF는 길이 아님(`requestReach`와 같음), 방문 집합으로 고리에서 멈춤

### Task 1-1: 서브넷 바깥 연결 (`subnetReach`)

- [x] **Step 1: 실패하는 테스트** (`tests/facts.spec.js`)
  - `'정상 구성: 퍼블릭은 public, NAT 있는 AZ의 프라이빗은 private, DB 서브넷은 isolated'` — `buildValidArch` 후 `computeFacts()`의 `subnetReach` 값 확인
  - `'IGW가 없으면 퍼블릭 서브넷도 isolated'`
  - `'NAT가 IGW와 이어지지 않으면 프라이빗 서브넷은 isolated'` (NAT-04와 같은 뜻)
- [x] **Step 2:** `npx playwright test facts` → FAIL (`computeFacts is not defined`)
- [x] **Step 3:** `computeFacts`의 `subnetReach` 부분 구현
- [x] **Step 4:** `npx playwright test facts` → PASS

### Task 1-2: 인터넷에서 닿음 / 밖으로 나감 (`internetIn`·`internetOut`)

- [x] **Step 1: 실패하는 테스트**
  - `'정상 구성: LB는 internetIn, EC2·RDS는 아님'`
  - `'EC2를 IGW와 직접 이으면 퍼블릭 서브넷일 때만 internetIn'` (판정 8·9 뜻)
  - `'프라이빗 EC2는 NAT 경로가 있을 때만 internetOut'`
  - `'반쯤 그린 구성(VPC 없음, 선 없는 박스)에서 예외 없이 빈 결과'` (Review Focus 2)
  - `'선이 고리 모양이어도 계산이 끝난다'` (Review Focus 3)
- [x] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS 확인

### Task 1-3: 요청 경로 (`reach`·`path`)와 AZ 장애 (`factsWithoutAz`)

- [x] **Step 1: 실패하는 테스트**
  - `'정상 구성: 사용자 → RDS reach가 true, path는 IGW·LB·EC2를 거친다'`
  - `'예시 hybrid: EC2 → 온프레미스 DB reach가 true (VGW·VPN 거쳐)'` (Review Focus 4)
  - `'예시 serverless: 사용자 → DynamoDB reach가 true (VPC 밖)'` (Review Focus 4)
  - `'예시 ha: AZ A를 꺼도 사용자 → RDS Standby 경로가 산다'`
  - `'EC2가 한 AZ뿐이면 그 AZ를 끄면 사용자 → DB 경로가 끊긴다'` (basic은 EC2가 두 AZ라 AZ B의 EC2를 지우고 확인)
- [x] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS 확인

### Task 1-4: 기존 판정과 나란히 비교 (`factsDiff`)

- [x] **Step 1:** `factsDiff` 구현 — 분류표에서 **사실**로 분류된 판정마다 "v1 판정이 걸렸나 / 사실로 보면 걸려야 하나"를 비교
- [x] **Step 2:** `tests/facts.spec.js`에 `'모든 예시에서 factsDiff 결과를 파일로 남긴다'` — 결과를 `test-results/facts-diff.json`에 쓰기 (테스트는 항상 통과, 기록용)
- [x] **Step 3:** 차이 목록을 이 문서 [52-1 차이 목록]에 옮기고, 항목마다 "엔진이 맞음 / v1이 맞음(엔진 고침)"을 표시 → 사용자 승인
- [x] **Step 4:** `/ship` (2.1.0) → 사용자 보고(화면 변화 없음: 결과만) → 커밋·PR (승인)

---

## 52-2 이후 (시작할 때 세부 작업 추가)

- **52-2는 둘로 나눔** (2026-12-04 사용자): 52-2a 판정(2.2.0) → 52-2b 제안·생각해 볼 점(2.3.0). 뒤 단계 버전은 하나씩 밀림 (52-3 2.4.0, 52-4 2.5.0, 52-5 2.6.0).
- **52-3도 둘로 나눔** (2026-12-04 사용자): 52-3a 흐름 점·채점(2.4.0) → 52-3b 장애 탭(2.5.0). 52-4 2.6.0, 52-5 2.7.0. 숫자 시뮬레이션(초당 요청·사용률·그래프·급증/공격)은 52-3b에서 함께 없앰 (사용자 결정) — 52-4는 비용 금액·크기 설정·저장 호환만.

### 52-2a 판정 이전 (2.2.0)

판정마다 바꾼 뜻 (분류표 + 직접 정한 점):
- 사실을 쓰는 곳은 `ctx.facts()` (buildContext에 붙임, 한 번만 계산).
- 1 진입 경로: 인터넷용 LB가 `internetIn`이 아니면 오류. 원인별 문구 (IGW와 안 이어짐 / 쓰는 AZ에 퍼블릭 서브넷 없음 = 제안 17 흡수). 사용자 → LB `reach`.
- 2 계층 배치: AZ에 서브넷이 없는 경우는 내부 LB만 (인터넷용은 1이 퍼블릭 서브넷까지 봄).
- 3·5 흐름·앱-DB: `reach`. 5는 "이어짐"(선이 있거나 닿음)으로 봐서, 선은 있는데 닿지 않는 이유는 8·20·24가 한 번만 알림.
- 4 DB 보호: 인터넷 쪽과 바로 이은 DB — `internetIn`이면 "닿아요", 아니면 "쓸 수 없는 연결" (둘 다 오류).
- 6 외부 통신: 프라이빗 EC2가 `internetOut`이 아니면 원인별 문구 (NAT 없음 / NAT가 IGW와 안 이어짐 = 제안 20 흡수). 서버가 먼저 여는 연결(CloudWatch·ECS Exec)이 닿지 않음 = 제안 19 흡수. 퍼블릭이 아닌 NAT는 그대로 경고.
- 7 고가용성: 지금 사용자 → DB(없으면 앱) 경로가 있을 때만, AZ마다 `factsWithoutAz`로 끊기는지. 문구는 "그 AZ가 멈추면 무엇이 함께 멈추는지".
- 8 서버 경로: 서브넷 안 서버가 IGW·사용자와 바로 이었는데 `internetIn`이 아님 → 오류 (사용자—프라이빗 EC2 포함).
- 9 서버 노출: 서버가 `internetIn` (퍼블릭 EC2—IGW도 포함).
- 11·12·17: `subnetReach` = public. 16·18: `reach` 못 함 → 오류. 24: Lambda가 이은 DB·서비스에 `reach` 못 함. 25: 점프 서버의 서브넷이 public이 아님.
- 26 삭제 (생각해 볼 점은 52-2b). 10·13~15·19~23·27·P1은 뜻 그대로 문구만.
- 결과 이름 "정상" → "필수 조건 충족".

- [x] **Step 1:** validation.js 다시 쓰기 (위 뜻, 문구 핵심만), 제안 17·19·20 삭제
- [x] **Step 2:** baseline-v1과 비교 — 바뀐 판정이 위 목록과 맞는지 확인, 표로 남김
- [x] **Step 3:** 테스트 문구 맞추기, regression 스냅샷 새로, `factsDiff`·baseline-v1 삭제
- [x] **Step 4:** Playwright로 사용자 테스트 확인 → `/ship` (2.2.0)

52-2a 결과 (v1 기준선 비교, 예시 9개 + 고쳐 보세요 3쌍): 달라진 것은 사용자—프라이빗 EC2(경고 9 → 오류 8, 승인)와, 하이브리드·서버리스(VPC) 예시에 고가용성 칭찬이 새로 붙은 것(AZ 하나를 꺼도 DB까지 감)뿐.
직접 정한 점: Standby는 본체와 선이 없어도 다른 AZ에 있으면 이어받음. 고가용성은 "지금 닿는 DB마다" 살아남아야 통과 (RDS 2개 + Standby 1개는 경고). 테스트용 기본 구성(helpers·regression)은 두 EC2를 모두 RDS와, NAT를 IGW와 잇도록 고침.

### 52-2b 제안·생각해 볼 점 (2.3.0)

- 분류표 "생각" 제안을 `THINK_RULES`(질문 + 장단점 한 줄 + 문서 링크)로, 결과 패널 오류·경고 아래. 판정 26도 여기로.
- "사실" 제안 7·10·13은 사실 위로. 제안 12 → 생각 + 장애 탭.
- EC2 역할·LB 종류: 짐작값을 처음에 채워 두고 판정은 정한 값 기준.
- 제안 문구 핵심만.

52-2b 결과: THINK_RULES를 따로 두지 않고 SUGGESTION_RULES 안에서 kind 'think'로 나눔 (미션·문제·비교가 같은 번호로 찾기 때문). 판정 26 → 생각 27 "서버 역할". 제안 12는 AZ 하나를 끄고 다시 계산해 밖으로 못 나가는 서버를 알림 (NAT—IGW 선도 봄).
사용자 결정 (2026-12-04): EC2 역할·LB 종류는 지금 방식(자동 짐작 + 직접 고르면 고정) 유지 — 그리는 도중 짐작을 굳히면 틀린 역할이 남음. 제안 12의 장애 탭 표시는 52-3에서.

- **(원래 계획) 52-2 판정 이전:** 분류표의 "사실" 판정을 `computeFacts` 위로 다시 작성(`js/rules/validation.js`), "생각" 항목은 새 배열 `THINK_RULES`(질문 + 장단점 한 줄 + 문서 링크), "삭제" 제거. 결과 문구 "정상" → "필수 조건 충족". 판정 26 "요청 방향" 삭제(생각해 볼 점으로). EC2 역할·LB 종류는 짐작값을 처음에 채워 두고 판정은 정한 값 기준(설명 패널에서 바꿈). 모든 판정·제안 문구를 핵심만 규칙으로 다시 씀. `regression.spec.js` 스냅샷 새로 만듦. 2.2.0
- **52-3a 흐름·채점 (2.4.0, 끝):** 흐름 점은 사실 계산기 `link`로 실제로 갈 수 있는 선만. 면접식 문제 채점(entryLb·appDb·appTwoAz·dbStandby·s3Files·ecrPrivate)을 사실 기준으로. 미션은 "선을 그어 보는" 단계 학습이라 선 기준 유지 (직접 정함).
- **52-3b 장애 탭 (2.5.0, 끝):** js/rules/faults.js(faultResult·faultSinglePoints·faultAzResults) + js/ui/simulate.js 새로. sim-canvas.js·simulateTraffic·장애 시계 삭제, simulation.js는 크기·Auto Scaling 도우미만 (52-4에서 정리). 비교 탭은 "AZ 하나가 멈추면" 칸으로. 직접 정함: 끌 수 있는 박스·병목 후보는 한 AZ(또는 IDC) 안에서 도는 것만 (IGW·LB·Lambda 등 관리형 다중 AZ 서비스는 빼고), 병목 기준은 판정 7과 같음(DB는 모두, 앱 서버는 하나라도). 제안 12는 AZ를 끄면 "밖으로 못 나감"으로 보임.
- **52-4 숫자 정리:** `simulateTraffic`의 숫자 부분·`js/rules/cost.js` 금액·크기 설정 제거. 비용 요인 표시. 저장 형식 `SAVE_VERSION` 2 + `migrateSaved`에서 없앤 칸 무시. (숫자 시뮬레이션은 52-3b에서 이미 없앰) 2.6.0 — 끝: js/data/cost.js = COST_HOW(요금 방식 한 줄 + 문서), performance.js·simulation.js·settings.spec.js 삭제 (PERF_OFF_PATH는 facts.js의 FACT_OFF_PATH로), 설명 패널 크기 칸·Auto Scaling 입력 칸 삭제 (그룹 영역은 그대로).
- **52-5 디자인:** 시안(2026-12-03, AWS 다이어그램 스타일)을 실제로: 서비스 = 테두리 없는 아이콘 + 아래 이름·*역할*, 서브넷 채움·그룹 아이콘 태그, AZ 제목 가운데, 얇은 어두운 선, 박스 크기 = 아이콘(선이 닿게), AWS Cloud 틀. 빠진 아이콘(Lambda·API Gateway·SQS·SNS·MGN·DMS·VGW·고객 게이트웨이·AWS Cloud·Region) 확인 → `scripts/setup-icons.js`. 좌표 의존 테스트를 도구 함수로 정리. 2.7.0 — 끝: NODE_W·NODE_H 48, 박스 가운데는 격자 반 칸(snapNode), AWS Cloud는 상태에 없는 그림(render.js awsCloudRect, 사용자·DB 관리자·IDC 쪽 제외), SAVE_VERSION 3(예전 박스 x+26·y+6), tests/helpers.js `mid`. 직접 정함: 아이콘 없을 때 카테고리 색 네모, 장애 표시는 아이콘 둘레 고리 + 위 이름표, 연결선 종류 색은 유지(굵기만 얇게), 빠진 아이콘 파일 이름은 묶음을 받아 확인 필요


## 분류표 (52-0 Task 0-1에서 채움)

사실 = 사실 계산기로 옮김 / 구조 = 박스·짝·개수 규칙 그대로(계산기 불필요) / 생각 = 생각해 볼 점 / 삭제. 2026-12-03 사용자 승인 (애매한 4개는 추천안).

**판정**

| 판정 | 분류 | 사실 계산기로 바꾼 뜻 | 메모 |
|---|---|---|---|
| 1 진입 경로 | 사실 | 사용자 → 입구(LB·서버리스 입구)가 `reach` | NET-01·12 |
| 2 계층 배치 | 사실 | 서버·LB의 `subnetReach`, LB가 쓰는 AZ마다 서브넷 | |
| 3 흐름 연결 | 사실 | 입구 → 앱 서버 `reach` | |
| 4 DB 보호 | 사실 | DB가 `internetIn`에 없음 | |
| 5 앱-DB 연결 | 사실 | 앱 → DB `reach` (VGW 너머 IDC DB 포함) | |
| 6 외부 통신 | 사실 | 프라이빗 EC2가 `internetOut` | 제안 19·20을 여기로 합침 |
| 7 고가용성 | 사실 | `factsWithoutAz`로 AZ 하나 꺼져도 사용자 → DB 경로 | |
| 8 서버 경로 | 사실 | 인터넷 쪽(IGW·사용자)과 바로 이었는데 `internetIn`이 아닌 서버 = 닿지 않는 연결 | NET-02. 사용자—프라이빗 EC2도 여기로 (52-1 차이, 승인) |
| 9 서버 노출 | 사실 | 서버가 `internetIn`에 있음 (경고) | 퍼블릭 서브넷 서버만 |
| 10 NAT 방향 | 사실 | NAT로 들어오는 요청은 닿지 않음 | NET-05 |
| 11 서버 위치 | 사실 | EC2의 `subnetReach` = public (경고) | |
| 12 DB 위치 | 사실 | DB의 `subnetReach` = public (경고) | |
| 13 Standby 접속 | 구조 | 그대로 | |
| 14 Replica 원본 | 구조 | 그대로 | |
| 15 DB 서브넷 AZ | 구조 | 그대로 (개수) | |
| 16 Session Manager 경로 | 사실 | EC2가 `internetOut` 또는 SSM 엔드포인트 `reach` | 경고 → 오류 (승인) |
| 17 컨테이너 위치 | 사실 | `subnetReach` = public (경고) | |
| 18 컨테이너 이미지 경로 | 사실 | 컨테이너가 `internetOut` 또는 ECR 엔드포인트 `reach` | 경고 → 오류 (승인) |
| 19 EKS 서브넷 AZ | 구조 | 그대로 (개수) | |
| 20 IDC 연결 경로 | 사실 | IDC ↔ VPC는 CGW–VPN/DX–VGW로만 `reach` | |
| 21 VPN·DX 연결 | 구조 | 그대로 (필수 짝) | |
| 22 마이그레이션 원본·대상 | 구조 | 그대로 | |
| 23 DMS 서브넷 AZ | 구조 | 그대로 (개수) | |
| 24 Lambda 연결 | 사실 | API GW → Lambda → DB `reach` (VPC 밖 Lambda는 RDS에 닿지 않음) | |
| 25 점프 서버 위치 | 사실 | 점프 서버가 `internetIn`에 있음 | |
| 26 요청 방향 | 삭제 → 생각 | | 결정 8 |
| 27 내부 Load Balancer | 사실 | 내부 LB가 `internetIn`에 없음 | NET-12 |
| P1 온프레미스 흐름 | 사실 | 사용자 → IDC 서버 → IDC DB `reach` | |

**제안**

| 제안 | 분류 | 사실 계산기로 바꾼 뜻 | 메모 |
|---|---|---|---|
| 1 DB 캐싱 | 생각 | | 성능 |
| 2 CDN | 생각 | | 성능·비용 |
| 3 S3·DynamoDB 전용 통로 | 생각 | | NAT로도 닿음. 비용·보안 |
| 4 자동 확장 | 생각 | | |
| 5 모니터링·감사 | 생각 | | |
| 6 Bastion 서버 | 생각 | | |
| 7 불필요한 연결 | 사실 | 어떤 경로에도 쓰이지 않는 선 | 제거 알림 유지 (승인) |
| 8 도메인(DNS) | 생각 | | |
| 9 웹 방화벽 | 생각 | | |
| 10 WAF를 사이에 둔 연결 | 사실 | CloudFront가 경로 밖 | 제거 알림 유지 (승인) |
| 11 LB 하나로 | 생각 | | |
| 12 NAT를 AZ마다 | 생각 | `factsWithoutAz`로 나가는 길 끊김을 장애 탭에 표시 | 생각 + 장애 탭 (승인) |
| 13 잘못된 WAF 연결 | 사실 | WAF가 입구(CloudFront·LB·API GW)에 붙지 않음 | WAF-02 A |
| 14 DB 서브넷 분리 | 생각 | | |
| 15 Session Manager로 관리 | 생각 | | |
| 16 Fargate 짝 | 생각 | | |
| 17 LB용 퍼블릭 서브넷 | 사실 | 인터넷용 LB가 프라이빗 서브넷이면 `internetIn`에 없음 | 판정 1 오류로 합침 (승인) |
| 18 ElastiCache 다른 AZ | 생각 | | |
| 19 서버 통신 경로 | 사실 | 판정 6으로 합침 | |
| 20 NAT에서 IGW로 | 사실 | 판정 6으로 합침 (IGW 없는 NAT = `internetOut` 아님) | |
| 21 IDC 연결 이중화 | 생각 | | |
| 22 MGN 스테이징 서브넷 | 생각 | | |
| 23 Lambda 여러 AZ | 생각 | | |
| 24 RDS Proxy | 생각 | | |
| 25 웹 서버 위치 | 생각 | | |
| 26 내부 Load Balancer | 생각 | | |


## 52-1 차이 목록 (52-1 Task 1-4에서 채움)

비교한 구성: 예시 9개 + "고쳐 보세요" 실수 5개 각각 (판정 1·3~9·11·12·16~18·20·24·25·27). 처음 3건, 2건은 비교 쪽·엔진을 고쳐 없앰.

| 예시 | 판정 | v1 | 사실 | 맞는 쪽 |
|---|---|---|---|---|
| tiers | 11 서버 위치 | 없음 | 걸림 | v1 (웹 서버의 퍼블릭 서브넷은 제안 25가 다룸, 51번 결정) → 비교식 고침 |
| serverless-vpc | 7 고가용성 | 없음 | 걸림 | v1 (RDS Proxy는 여러 AZ에 걸친 관리형인데 엔진이 AZ와 함께 껐음) → 엔진 고침 |
| fix: 사용자—EC2 | 9 서버 노출 | 걸림(경고) | 안 걸림 | 엔진 (프라이빗 EC2는 공인 IP·IGW 경로가 없어 노출이 아니라 닿지 않음, NET-02) → 52-2에서 판정 8(오류)로 (사용자 승인) |


## 진행 상태

| 단계 | 상태 | 브랜치·PR |
|---|---|---|
| 52-0 준비 | 끝 (2.0.0) | refactor/52-v2 |
| 52-1 사실 계산기 | 끝 (2.1.0) | refactor/52-v2 |
| 52-2a 판정 이전 | 끝 (2.2.0) | refactor/52-v2 |
| 52-2b 제안·생각 | 끝 (2.3.0) | refactor/52-v2 |
| 52-3a 흐름·채점 | 끝 (2.4.0) | refactor/52-v2 |
| 52-3b 장애 탭 | 끝 (2.5.0) | refactor/52-v2 |
| 52-4 숫자 정리 | 끝 (2.6.0) | refactor/52-v2 |
| 52-5 디자인 | 끝 (2.7.0) | refactor/52-v2 |
