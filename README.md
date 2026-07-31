# 면접 일정 자동편성 (v3)

엑셀을 넣으면 면접 일정이 나오는 **웹앱**. 설치도 서버도 없다 — 브라우저만으로 돈다.

> **공개 저장소 안내** — 코드와 익명화된 샘플 데이터만 담는다.
> 내부 문서(`docs/`)와 브랜드 자산은 포함하지 않는다.
> `data/` 의 엑셀은 이름·조직·지역이 모두 가상값으로 치환된 생성 데이터다.

| 읽는 사람 | 문서 |
|---|---|
| 인사 담당자 | [사용안내.md](사용안내.md) |
| 배포하는 사람 | [배포.md](배포.md) |
| 코드를 고치는 사람 | 이 문서 |

---

## 무엇을 자동화하나

현행 업무는 5단계 전량 수작업이다.

```
① 지원자 엑셀 정리 → ② 각 조직에 전달 → ③ 면접 담당자 선별 → ④ 희망자 취합 → ⑤ 면접 일정 분배
```

이 앱은 **⑤ 를 자동화하고, ①~④ 를 없애는 길도 함께** 제공한다.

| 경로 | 겨냥하는 단계 | 전제 |
|---|---|---|
| **엑셀 경로** | **⑤** (④의 회신 엑셀을 그대로 흡수) | 업무 방식을 바꾸지 않는다 — 엑셀을 계속 쓴다 |
| **신청 경로** | **①~④** | 팀이 포털에서 직접 신청한다 — 조직의 일하는 방식이 바뀐다 |

둘은 **같은 앱 안에 있고 같은 저장소를 공유한다.** 규칙 하나로 갈린다.

```
취합파일.xlsx 가 있으면   → 엑셀 경로
없고 신청 데이터가 있으면 → 신청 경로
```

화면은 어느 쪽에서 왔는지 구분하지 않는다 — 두 경로가 같은 모양의 `Payload` 를 내기 때문이다.

---

## 아키텍처 — 파이프라인 + Functional Core, Imperative Shell

업무 5단계가 곧 코드의 5개 모듈이다. **규칙을 고칠 때 어느 파일을 볼지가 이름으로 드러난다.**

```
 ①            ②③            ④              ⑤            내보내기
xlsx ──▶ RawTeam ──▶ Payload ──▶ Request[] ──▶ Result ──▶ CSV
 ingest      resolve      collect       schedule     report
 (순수)       (순수)        (순수)      (순수·무수정)    (순수)
                    ▲                              │
              io/ (파일·IndexedDB·LLM) ─── shell ──┘
                    └── components/ (화면)
```

- **Functional Core (`app/src/core/`)** — 입력을 받아 출력을 돌려주는 순수 함수. 파일도 네트워크도
  화면도 모른다. `import` 문에 React·DOM·fetch·fs 가 나오면 안 된다. 이 한 줄이
  "편성 로직만 따로 고칠 수 있다" 를 물리적으로 보장한다.
- **Imperative Shell (`app/src/io/`)** — 부수효과. 얇게 유지하고 core 를 호출만 한다.

객체지향이 아니다. 클래스·상속·상태 없이 `데이터 → 함수 → 데이터` 로만 흐른다.

### 모듈마다 안내문이 있다

각 폴더의 `README.md` 가 **무엇이 들어오고, 무엇이 나가고, 규칙을 바꾸려면 어느 함수를 보면 되는지**를 적고 있다.

| 모듈 | 하는 일 | 안내문 |
|---|---|---|
| `core/ingest/` | ① 엑셀 한 장 → 행 목록 | [README](app/src/core/ingest/README.md) |
| `core/resolve/` | ②③ 마스터 조인 · 대상 선별 | [README](app/src/core/resolve/README.md) |
| `core/collect/` | ④ 희망 취합 · 제출 병합 | [README](app/src/core/collect/README.md) |
| `core/schedule/` | ⑤ 타임슬롯 편성 | [README](app/src/core/schedule/README.md) |
| `core/report/` | 내보내기 표 만들기 | [README](app/src/core/report/README.md) |
| `io/` | 파일 · 저장소 · LLM · 백업 | [README](app/src/io/README.md) |

---

## 폴더

| 경로 | 내용 |
|---|---|
| `app/` | **본체.** 정적 웹앱 (React + Vite) |
| `app/src/core/` | 순수 함수 계층 — 위 5개 모듈 |
| `app/src/io/` | 부수효과 계층 |
| `app/src/components/` `lib/` | 화면 |
| `app/public/portal/` | ④ 신청 포털 — 빌드 없는 순수 HTML·CSS·JS |
| `app/public/config.js` | 배포 설정 (LLM 키) — 번들 밖이라 재빌드 없이 교체된다 |
| `data/` | 샘플 엑셀 (`취합파일.xlsx` 1개 + `희망지원자_{팀}_*.xlsx`) |
| `tests/golden/` | 이식 정확성의 정답지 — `python tests/make_golden.py` 로 만든다 |
| `legacy-server/` | **옛 파이썬 서버.** 지우지 않는다 — 골든 정답지를 만드는 근거다 |
| `legacy-web/` `legacy-portal/` | 전환 전 원본. 되짚어볼 때 쓴다 |
| `archive/` | v1 엔진 소스 · UI 참조본 |

---

## 개발

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm run build      # app/dist/
npm test           # 89건
```

요구 버전 — Node ≥ 20.19. **파이썬은 골든 정답지를 다시 만들 때만 필요하다** (Python ≥ 3.9 + openpyxl).

### 검사

```bash
cd app && npm test
```

| 무엇 | 어디 | 건수 |
|---|---|---|
| 편성 엔진 | `core/schedule/__tests__/` | 27 |
| 파서 골든 대조 (20개 실 파일) | `core/ingest/__tests__/golden.test.ts` | 21 |
| 면접관 컬럼 규칙 | `core/ingest/__tests__/interviewer.test.ts` | 16 |
| **조인·선별 골든 대조** | `core/resolve/__tests__/golden.test.ts` | 3 |
| 조인·선별 단위 | `core/resolve/__tests__/resolve.test.ts` | 11 |
| 취합·병합 | `core/collect/__tests__/` | 11 |

**골든 대조**가 이 저장소의 핵심 안전장치다. TS 파이프라인이 원본 파이썬(`legacy-server/`)과
**완전히 같은 결과**를 내는지 실 데이터로 확인한다.

```bash
python tests/make_golden.py    # 정답지 다시 만들기 (data/ 를 바꿨을 때)
```

기대값 — 요청 109건 → 매칭 69건 · 대상 60명 · 제외 23명 · 파일 8개

### 끝단 검증

빌드본을 실제 브라우저에 띄워 엑셀 업로드부터 편성까지 확인한다.

```bash
cd app
python -m http.server 8899 --directory dist &
node scripts/e2e.mjs
```

스크린샷이 `tests/screenshots/` 에 남는다.

---

## v2 → v3 에서 바뀐 것

| | v2 | v3 |
|---|---|---|
| 실행 | `실행.command` 더블클릭 (macOS 전용) | 브라우저로 주소 열기 (OS 무관) |
| 전제 | Python 3 + `pip install openpyxl` | 없음 |
| 엑셀 파싱 | `openpyxl` (서버) | ExcelJS (브라우저) |
| 저장 | sqlite `memo.db` | IndexedDB + 백업 파일 |
| LLM 키 | 환경변수 · `secrets_local.py` | `config.js` (번들 밖) |
| 라우팅 | `/admin` (서버 fallback 필요) | `#/admin` (정적 호스트 무관) |
| 두 앱 | 별개 실행 (포트 8765 / 8877) | 하나로 통합 · 저장소 공유 |
| 코드 배치 | 언어·계층별로 흩어짐 | 업무 5단계 = 5개 모듈 |

**화면은 바뀌지 않았다.** JSX 구조·클래스명·문구·레이아웃 그대로이며, 바뀐 것은
`import` 경로와 데이터를 가져오는 방식이다.

`sched.js`(편성 엔진)는 **한 글자도 고치지 않았다.** 위치만 옮겼다 —
검토서에서 실측 검증을 마친 코드라 손대면 측정치를 다시 받아야 한다.

---

## 알려진 한계

| 항목 | 내용 |
|---|---|
| 여러 팀 동시 신청 | 서버가 없어 불가능하다. 같은 PC 공유 또는 `.json` 파일 병합으로 우회한다 |
| API 키 노출 | 정적 웹앱은 키를 숨길 수 없다. 전용 테스트 키를 쓰고 `config.js` 로 교체한다 |
| 브라우저 데이터 삭제 | 자료가 함께 사라진다. 백업 내보내기가 대비책이다 |
| `file://` 로 열기 | IndexedDB 가 막히는 브라우저가 있다. `http(s)` 경로 배포를 권장한다 |
| `avoidFirstSlot: 'hard'` | 블록 확장이 한 세션씩만 되어 그 세션이 첫 타임이면 자리를 못 찾는다. 미배정이 날 수 있다 |
| 공휴일 | 데이터가 없어 처리하지 않는다. 주말만 건너뛴다 (A-10) |
| 증분 재편성(pin) | 버전 저장·복원은 되지만 부분 고정 편성은 범위 밖이다 |
| 합동면접 주관팀 | `teams[0]` 은 이름 알파벳순이다. 표시 계층만 고쳤고 비용 함수는 그대로다 |
| 면접관 교대 | `rotateEvery` 는 표시용이다. 제약이 아니다 (A-06 미확정) |
| 조 수 산출의 면접실 비용 | 인원이 줄었는데 조가 느는 역설이 남아 있다. `조 수` 를 숫자로 고정하면 회피된다 |
| 소프트 위반 문서값 | v2 README 는 `③6 ④7` 로 적었으나 현재 코드·데이터로는 `③4 ④6` 이다. 전환 전 원본으로 돌려도 같으므로 문서가 오래된 것이다 |
