# 지원자 면접 신청 포털 Design System

## 0. Research Log

- Embedded refs: Airtable, IBM, Notion을 검토하고 `taste-skill` + Airtable의 데이터 구조를 선택했다. 시각 브랜드는 사용자의 요청에 따라 LG 공식 CI를 최우선 기준으로 삼는다.
- Lazyweb: 채용 후보자 대시보드 2개 질의, Employment Hero·Wellfound·Homerun 3개 화면을 직접 확인했다. 고정 역할 영역, 상단 검색·상태 필터, 넓은 후보자 작업면, 즉시 상태 변경 패턴을 가져왔다.
- Imagen drafts: `/Users/woobinlee/.codex/generated_images/019fb0a0-bf40-7881-9a9e-ea5fe94ad3cf/call_MogBWN9HiIyWGYAURFghPb2e.png`의 A안을 기본으로 선택하고 B안의 목록-상세 흐름을 결합했다. 생성 이미지는 레이아웃 연구용이며 제품에 포함하지 않는다.
- LG CI: 공식 [CI 규정](https://www.lg.co.kr/about/ci/element)의 조합형 로고, Clear Space, 컬러 시스템을 적용한다. 공식 색상은 LG RED `RGB 165 0 52`와 LG GRAY `RGB 107 107 107`이며 로고는 변형·재조합하지 않는다.
- Skipped lanes: 없음.

## 1. Atmosphere & Identity

밝고 정돈된 LG 채용 운영실이다. 복잡한 지원자 데이터는 촘촘하게 보여주되, 사용자가 지금 어느 팀으로 누구를 신청하는지 항상 분명해야 한다. 시그니처는 **LG RED 선택 레일**이다. 현재 역할, 활성 필터, 주요 실행이 같은 붉은색 계열로 이어져 화면을 읽는 방향을 만든다.

Design read: HR과 현업 면접팀을 위한 LG 브랜드 운영형 대시보드이며, Airtable 계열의 구조화된 데이터 언어를 LG CI 색과 절제된 상호작용으로 재구성한다.

Design dials: `DESIGN_VARIANCE 4` · `MOTION_INTENSITY 2` · `VISUAL_DENSITY 7`.

## 2. Color

| 역할 | 토큰 | 값 | 용도 |
|---|---|---|---|
| Canvas | `--canvas` | `#F6F6F6` | 앱 배경 |
| Surface | `--surface` | `#FFFFFF` | 테이블·패널 |
| Surface soft | `--surface-soft` | `#FAFAFA` | 필터·보조 행 |
| Surface selected | `--surface-selected` | `#FFF1F5` | 선택 행·활성 필터 |
| Ink | `--ink` | `#1A1A1A` | 제목·본문 |
| Ink muted | `--ink-muted` | `#6B6B6B` | 공식 LG GRAY·보조 설명 |
| Ink faint | `--ink-faint` | `#929292` | 비활성·메타 |
| Border | `--border` | `#DDDDDD` | 기본 경계 |
| Border strong | `--border-strong` | `#BBBBBB` | 입력 포커스 전 경계 |
| Accent | `--accent` | `#A50034` | 공식 LG RED·주요 행동·선택 |
| Accent hover | `--accent-hover` | `#87002A` | 주요 행동 호버 |
| Accent text | `--accent-text` | `#87002A` | 밝은 배경 위 링크 |
| Success | `--success` | `#13795B` | 신청 완료 |
| Success soft | `--success-soft` | `#EAF7F1` | 성공 배지 |
| Warning | `--warning` | `#A15C07` | 복수 팀 신청 |
| Warning soft | `--warning-soft` | `#FFF7E6` | 경고 배지 |
| Error | `--error` | `#B42318` | 오류·취소 |
| Error soft | `--error-soft` | `#FEF3F2` | 오류 메시지 |
| Focus | `--focus` | `#F18EAE` | 포커스 링 |

규칙:

- LG RED는 현재 역할, 선택, 주요 실행에만 사용한다.
- 공식 조합형 로고의 색은 바꾸지 않는다. UI용 hover·soft 색은 기능 상태용 파생색이며 로고에 적용하지 않는다.
- 상태 색은 반드시 텍스트나 아이콘과 함께 사용한다.
- 페이지 배경에 장식용 그라디언트를 사용하지 않는다.

## 3. Typography

Font stack: `Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Segoe UI", sans-serif`.

| 단계 | 토큰 | 크기 / 행간 | 굵기 | 용도 |
|---|---|---|---|---|
| Page title | `--type-title` | `24px / 1.3` | 700 | 화면 제목 |
| Section | `--type-section` | `18px / 1.4` | 700 | 패널 제목 |
| Body | `--type-body` | `15px / 1.55` | 400 | 기본 본문 |
| Body small | `--type-small` | `13px / 1.45` | 400 | 표·보조 정보 |
| Label | `--type-label` | `12px / 1.4` | 600 | 필드·배지 |
| Metric | `--type-metric` | `28px / 1.1` | 750 | HR 요약 수치 |

규칙:

- 본문은 13px 아래로 내려가지 않는다.
- 숫자는 `font-variant-numeric: tabular-nums`를 사용한다.
- 한글 제목은 낱글자 고아 줄바꿈이 생기지 않도록 충분한 폭을 둔다.

## 4. Spacing & Layout

Base unit: 4px.

| 토큰 | 값 |
|---|---|
| `--space-1` | `4px` |
| `--space-2` | `8px` |
| `--space-3` | `12px` |
| `--space-4` | `16px` |
| `--space-5` | `20px` |
| `--space-6` | `24px` |
| `--space-8` | `32px` |
| `--space-10` | `40px` |

- 최대 작업 폭: 1600px.
- 데스크톱: 248px 필터 레일 + 유동 테이블.
- 태블릿: 필터를 상단 접이식 영역으로 이동.
- 모바일: 한 열, 테이블을 정보 카드로 재배치.
- 앱 셸은 `100dvh`의 헤더/본문 그리드다. 본문만 세로 스크롤하며 `min-block-size: 0`을 갖는다.
- 드로어는 자체 스크롤을 소유한다.

## 5. Components

### Button

- 구조: native `button`, 선택적 SVG 아이콘, 텍스트.
- 변형: primary, secondary, quiet, danger.
- 상태: default, hover, active, focus-visible, disabled, busy.
- 접근성: 최소 높이 40px, 포커스 링, 아이콘 전용 버튼은 `aria-label` 필수.
- 모션: 눌림 피드백은 120ms `transform`.

### LG BrandMark

- 에셋: `assets/lg-ci-lockup.jpg`, LG 공식 CI 페이지가 제공하는 심벌마크·로고타이프 조합형.
- 사용: 앱 헤더 왼쪽에만 한 번 표시한다.
- 금지: 자르기, 비율 변경, 색상 변경, 심벌·로고타이프 분리, 다른 문구와 재조합.
- Clear Space: 로고 이미지 주변에 최소 `--space-4`의 빈 공간을 두고 그 안에 경계선·배지·제품명을 넣지 않는다.
- 접근성: 대체 텍스트는 `LG`로 제공한다.

### Field

- 구조: `label` + `input` 또는 `select` + 선택적 도움말.
- 상태: default, hover, focus, invalid, disabled.
- 접근성: 모든 입력은 화면에 보이는 레이블과 연결한다.

### FilterRail

- 구조: 검색, 선택 필드, 신청 상태, 초기화 버튼.
- 레이아웃: desktop sticky rail, tablet/mobile top stack.
- 상태: 기본, 활성 필터 있음, 결과 없음.
- 스크롤 소유자: 앱 본문.

### CandidateTable

- 구조: caption, header, row, cell, action.
- 상태: loading, populated, empty, selected, requested.
- 모바일: 각 행을 카드로 재배치하고 헤더를 숨긴다.
- 접근성: 실제 `table` 의미 구조를 유지하고 행 작업 버튼에 지원자 이름을 포함한 레이블을 준다.

### StatusBadge

- 변형: neutral, requested, joint.
- 색상만으로 의미를 전달하지 않는다.

### DetailDrawer

- 구조: backdrop + `dialog` 패널 + 제목 + 정보 + 면접관 입력 + 작업.
- 상태: open, saving, error.
- 접근성: native `dialog`, Escape 닫기, 열린 뒤 제목으로 포커스 이동, 닫힌 뒤 트리거로 복귀.
- 모션: 220ms opacity/transform, reduced motion에서 즉시 전환.
- 스크롤 소유자: drawer body.

### MetricCard

- 구조: label, value, explanation.
- 상태: populated, zero.
- 레이아웃: overflow-safe intrinsic grid.

### Toast

- 구조: `role=status`, 한 문장 피드백.
- 상태: success, error.
- 모션: 180ms opacity/transform, reduced motion에서 즉시 표시.

## 6. Motion & Interaction

| 종류 | 시간 | 이징 | 용도 |
|---|---|---|---|
| Micro | 120ms | ease-out | 버튼 눌림·행 호버 |
| Standard | 220ms | cubic-bezier(0.2, 0.8, 0.2, 1) | 드로어·토스트 |

- 상태 변화와 조작 피드백만 움직인다.
- `transform`과 `opacity`만 애니메이션한다.
- `prefers-reduced-motion: reduce`에서 전환을 제거한다.
- 자동 재생, 장식용 움직임, 스크롤 효과는 사용하지 않는다.

## 7. Depth & Surface

전략은 **tonal shift + restrained border**다.

- 앱 배경과 작업면의 색 차이로 1차 깊이를 만든다.
- 테이블·드로어는 1px 경계를 사용한다.
- 드로어에만 `0 20px 50px rgb(15 23 42 / 0.18)` 그림자를 허용한다.
- 일반 카드에는 큰 그림자와 유리 효과를 사용하지 않는다.
- 모서리: 입력 8px, 버튼 8px, 패널 12px, 배지 pill.
- 공식 LG 로고는 그림자·필터·마스크를 적용하지 않고 흰 표면에 원본 비율로 표시한다.

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- WCAG 2.2 AA.
- 본문 대비 4.5:1 이상, 큰 글자와 UI 경계 3:1 이상.
- 마우스 없이 역할 전환, 필터, 상세, 신청, 취소, 다운로드를 수행할 수 있어야 한다.
- 모든 포커스가 시각적으로 보여야 한다.
- 375px에서 주요 콘텐츠의 가로 스크롤을 허용하지 않는다.
- 상태 색에는 항상 텍스트 레이블을 붙인다.
- `prefers-reduced-motion`을 존중한다.

### Accepted Debt

없음.
