# LG 면접 일정 포털 Design System

## 0. Reference

- 시각 기준: `candidate-selection-demo/DESIGN.md`와 검증된 지원자 신청 데모.
- 브랜드 기준: LG 공식 CI 조합형 로고와 LG RED `#A50034`, LG GRAY `#6B6B6B`.
- 제품 기준: 기존 면접 일정 엔진과 운영 기능을 유지하되 역할별 URL로 정보를 분리한다.
- 방향: 밝고 정돈된 LG 채용 운영실. 장식보다 일정, 사람, 다음 행동을 빠르게 읽게 한다.

## 1. Roles and information boundaries

| 경로 | 사용자 | 보여주는 정보 |
|---|---|---|
| `/` | 데모 검토자 | 네 역할의 목적과 바로가기 |
| `/applicant` | 지원자 | 본인 일정, 참여 팀, 조, 접속 링크 |
| `/team` | 면접관팀 | 선택 팀의 일정, 면접관, 입장 블록 |
| `/interview` | 실제 면접관 | 지원자 정보, 질문 초안, 면접 메모 |
| `/admin` | HR 간사 | 전체 일정, 경고, 설정, 파일, 수동 이동, 내보내기 |

실제 인증은 데모 범위가 아니다. 역할과 사람 선택기는 인증을 대신하는 데모 장치이며 화면에 그 사실을 명시한다.

## 2. Color

| 토큰 | 값 | 용도 |
|---|---|---|
| `--canvas` | `#F6F6F6` | 앱 배경 |
| `--surface` | `#FAFAFA` | 보조 면 |
| `--panel` | `#FFFFFF` | 패널 |
| `--selected` | `#FFF1F5` | 선택 행과 활성 상태 |
| `--ink` | `#1A1A1A` | 제목과 본문 |
| `--muted` | `#6B6B6B` | LG GRAY, 보조 설명 |
| `--faint` | `#929292` | 비활성 메타 |
| `--line` | `#DDDDDD` | 기본 경계 |
| `--line-strong` | `#BBBBBB` | 입력 경계 |
| `--crimson` | `#A50034` | LG RED, 주요 실행과 선택 |
| `--crimson-hover` | `#87002A` | 주요 실행 hover |
| `--crimson-soft` | `#FFF1F5` | 선택 배경 |
| `--focus` | `#F18EAE` | focus-visible |
| `--success` | `#13795B` | 정상 완료 |
| `--success-soft` | `#EAF7F1` | 정상 완료 배경 |
| `--warning` | `#A15C07` | 운영 경고 |
| `--warning-soft` | `#FFF7E6` | 운영 경고 배경 |
| `--error` | `#B42318` | 오류 |
| `--error-soft` | `#FEF3F2` | 오류 배경 |

LG RED는 현재 역할, 선택, 주요 실행에만 쓴다. 상태는 색과 텍스트를 함께 표시한다. 장식용 그라디언트는 쓰지 않는다.

팀 소속 칩은 `--color-team-1-bg/ink`부터 `--color-team-8-bg/ink`까지의
저채도 회색·청회색·웜그레이 팔레트를 순환 사용한다. 정확한 값은 `web/src/index.css`의
`@theme`에서 관리하며 LG RED와 의미가 겹치지 않게 한다.

## 3. Typography

글꼴은 `Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Segoe UI", sans-serif`다.

| 단계 | 크기 / 행간 | 굵기 |
|---|---|---|
| Page title | `24px / 1.3` | 700 |
| Section | `18px / 1.4` | 700 |
| Body | `15px / 1.55` | 400 |
| Small | `13px / 1.45` | 400 |
| Label | `12px / 1.4` | 600 |
| Metric | `28px / 1.1` | 750 |

- 데이터 숫자는 tabular figures를 사용한다.
- 한글 문장은 `word-break: keep-all`과 `text-wrap: pretty`를 사용한다.
- 표 안에서도 본문은 11px 아래로 내리지 않는다.

## 4. Spacing and layout

기본 단위는 4px다. 간격은 4, 8, 12, 16, 20, 24, 32, 40px을 사용한다.

- 최대 작업 폭: 1600px.
- 공통 헤더: 흰색, 하단 1px 경계, LG 로고에 16px Clear Space.
- 역할 화면: 24px 기본 거터, 모바일 16px.
- `/admin`: 데스크톱은 280px 운영 설정 `aside`와 유동 일정 영역의 2열 구조다.
  태블릿·모바일에서는 운영 설정이 일정 위로 쌓인다.
- `/admin` 일정 영역 상단에는 학력 분리, 면접관 중복, 동일 팀 연속, 첫 타임 회피
  네 조건만 고정한다. 파서 경고, 요약 지표, 팀별 수요는 상시 화면에서 제거한다.
- `/interview`: 최소 280px 목록과 유동 워크스페이스. 900px 아래 한 열.
- 375px에서 문서 자체 가로 스크롤은 금지한다.
- 시간표만 자신의 `overflow-x: auto`를 소유한다.
- 전체 앱은 `min-height: 100dvh`를 사용한다.

## 5. Components

### BrandMark

- `/assets/lg-ci-lockup.jpg` 원본을 흰 배경 위에 표시한다.
- 비율, 색, 심벌·로고타이프 조합을 바꾸지 않는다.
- 이미지 주변 16px 안에 경계, 문구, 배지를 놓지 않는다.
- 대체 텍스트는 `LG`다.

### PortalShell

- BrandMark, 제품명, 현재 역할, 다섯 경로의 내비게이션을 제공한다.
- 활성 경로는 LG RED 레일과 텍스트로 표시한다.
- 역할별 선택기와 HR 작업은 별도 context/actions 슬롯에 둔다.
- 모바일에서 헤더와 역할 내비게이션이 두 줄로 재배치된다.

### Panel and Metric

- Panel: 흰색, 1px line, 12px radius.
- Metric: label, tabular value, 한 줄 설명. 카드 전체를 클릭 대상으로 만들지 않는다.
- 일반 카드에는 큰 그림자를 쓰지 않는다.

### Button

- 변형: primary, outline, ghost.
- 최소 높이 40px, radius 8px.
- hover는 색 변화, active는 120ms `scale(.98)`.
- disabled는 투명도와 포인터 상태를 함께 바꾼다.

### Field

- 보이는 label과 native input/select를 연결한다.
- 최소 높이 40px, radius 8px.
- focus-visible은 3px focus 색 링이다.

### Segmented control

- 연한 회색 컨테이너 안에 동일 높이의 버튼을 둔다.
- active는 LG RED 배경과 흰 글자다.
- 역할 전환과 팀 선택에 같은 상태 언어를 쓴다.

### Timetable

- 날짜별 제목, 내부 가로 스크롤 표, 시간 열, 조 열로 구성한다.
- 학력은 무채색 배지, 합동은 crimson soft 배지다.
- 선택 팀 외 일정은 흐리되 읽을 수 있어야 한다.
- `/team`의 읽기용 밀도 높은 표에 사용한다.

### Admin schedule board

- `/admin` 전용이며 기존 Timetable과 렌더 경로를 공유하지 않는다.
- 하루의 모든 세션을 세로 문서 스크롤 없이 확인할 수 있도록 시간 행과 카드를 압축한다.
- 카드 왼쪽은 `학사/석사/박사 + 지원자 이름`, 오른쪽은 `소속 2글자 컬러 칩 + 면접관 이름`을 표시한다.
- 지원자와 면접관 영역 사이에는 시각적 분리선을 둬 역할을 즉시 구분한다.
- `지원자 | 면접관` 열 라벨은 두 영역 자체로 구분되므로 표시하지 않는다.
- 빈 슬롯은 일반 카드와 확실히 다른 회색 면·점선 경계로 표시하며 드래그 가능한 위치만 LG RED로 강조한다.
- 오전과 오후 사이에는 설정된 점심 시간을 별도 행으로 표시한다.
- 우측 화살표 열은 두지 않는다. 좌측 드래그 핸들이 데스크톱 드래그와
  `이동 위치 선택` 버튼을 겸해 터치와 키보드 이동을 유지한다.
- 보드만 내부 가로 스크롤을 소유하고, 페이지 전체에는 가로 스크롤을 만들지 않는다.

### Help tip

- 운영 규칙의 긴 설명은 화면에 상시 노출하지 않고 해당 라벨 옆 도움말 버튼에 둔다.
- hover, keyboard focus, tap에서 같은 설명을 표시하고 `aria-describedby`로 연결한다.
- 도움말 버튼은 최소 40px 포인터 영역과 focus-visible 링을 유지한다.

### MeetingWorkspace

- 접속 정보, 지원자 정보, 질문 초안, 메모를 한 작업 흐름으로 배치한다.
- 질문 생성 실패가 지원자 정보와 메모를 가리지 않는다.
- `/interview`에서는 inline panel, 시간표에서는 drawer 안에 같은 본문을 사용한다.

### Empty and error

- 무엇이 비었는지, 다음 행동이 무엇인지 한 문장으로 알린다.
- 오류는 error soft 배경과 텍스트를 함께 사용한다.
- 로딩은 `role="status"`를 갖는다.

## 6. Motion and interaction

| 종류 | 시간 | 속성 |
|---|---|---|
| Micro | 120ms | transform, opacity, color |
| Standard | 220ms | transform, opacity |

상태 변화와 조작 피드백만 움직인다. `prefers-reduced-motion: reduce`에서는 전환을 제거한다.

## 7. Accessibility

- WCAG 2.2 AA를 목표로 한다.
- 모든 대화형 요소에 키보드 포커스를 표시한다.
- 버튼과 폼 컨트롤은 최소 40px 높이다.
- 모바일 문서 가로 스크롤을 만들지 않는다.
- 링크가 새 창을 열 때 문맥상 목적이 분명해야 한다.
- 개인정보 마스킹은 HR만 조작하며 지원자 화면에는 다른 사람 정보를 표시하지 않는다.

## 8. Accepted debt

- 데모는 실제 로그인, SSO, 권한 검증, PWA, 네이티브 앱을 포함하지 않는다.
- 개발 전용 React 진단 도구는 승인된 “새 의존성 없음” 범위를 지키기 위해 추가하지 않는다.
- Lighthouse 배포 URL 감사는 로컬 데모 서버 범위 밖이며 실제 브라우저 반응형 QA로 대체한다.
