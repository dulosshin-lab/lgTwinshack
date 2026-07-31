# io — 부수효과 계층 (Imperative Shell)

`core/` 는 순수 함수만 담는다. 파일을 읽고, 저장하고, 네트워크를 부르는 일은 전부 여기 있다.
**얇게 유지한다** — 판단이 생기면 그건 `core/` 로 가야 한다는 신호다.

| 파일 | 하는 일 | 서버 시절 |
|---|---|---|
| `idb.ts` | IndexedDB 얇은 감싸개 · 저장소 정의 | — |
| `files.ts` | 엑셀 원본 보관 (목록·저장·삭제) | `data/` 폴더 · `/api/upload` · `/api/files` |
| `dataset.ts` | 파이프라인 구동 + 캐시 · **데이터 소스 선택** | `GET /api/applicants` |
| `xlsx.ts` | ExcelJS → `Sheet` 변환 | `openpyxl` |
| `db.ts` | 메모 · 질문지 · 이동로그 · 편성 버전 | `store.py` (sqlite) |
| `submissions.ts` | 포털 신청 읽기 · `.json` 제출 취합 | — |
| `llm.ts` | 질문지 생성 호출 | `store.py` 의 `make_questions` |
| `config.ts` | 런타임 설정 (`window.APP_CONFIG`) | 환경변수 · `secrets_local.py` |
| `backup.ts` | 전체 백업 / 복원 / 비우기 | `memo.db` 파일 복사 |
| `download.ts` | CSV·파일 내려받기 | `/api/*.csv` |

## 데이터 소스는 하나의 규칙으로 갈린다

`dataset.ts` 의 `buildPayload()`:

```
취합파일.xlsx 가 있으면   → 엑셀 경로 (① ingest → ②③ resolve)
없고 신청 데이터가 있으면 → 신청 경로 (④ collect)
```

담당자가 "왜 이 데이터가 보이나" 를 바로 알 수 있게 단순하게 뒀다.

## ExcelJS 는 늦게 부른다

번들의 대부분(약 930KB)이 ExcelJS다. `xlsx.ts` 가 **엑셀을 실제로 읽을 때만** 동적 `import` 로
내려받는다. 신청 포털 경로만 쓰는 담당자는 이 코드를 아예 받지 않는다.

## 조심할 것

### 1. LLM 최소 전송이 여기서만 지켜진다

서버가 있을 때는 프런트가 무엇을 보내든 서버가 요약을 새로 만들어 최소 전송을 보장했다.
그 관문이 사라졌으므로 `llm.ts` 의 **`LLM_FIELDS` 화이트리스트가 유일한 방어선**이다.
이름·생년월일·성별·국적·병역·학교명·학점은 나가지 않는다. 필드를 늘릴 때 반드시 다시 생각한다.

### 2. API 키는 숨길 수 없다

정적 웹앱에는 서버가 없다. `config.js` 에 적은 키는 브라우저 개발자 도구로 누구나 본다.
숨기는 대신 **갈아끼우기 쉽게** 두었다 — 번들 밖 파일이라 재빌드 없이 교체된다.

### 3. 저장소 정의는 두 곳이 맞아야 한다

`idb.ts` 의 `STORES` 와 `app/public/portal/storage.js` 의 `stores` 는 **같은 목록**이어야 한다.
어느 쪽이 먼저 열려도 같은 스키마가 만들어져야 하기 때문이다. 한쪽만 고치면 다른 쪽이
없는 저장소를 찾게 된다.

### 4. 브라우저를 지우면 데이터가 사라진다

서버 시절 `memo.db` 파일 하나면 됐던 백업이 이제 `backup.ts` 의 내보내기다.
담당자 화면(HR 간사 → 백업)에 버튼이 있고, 안내문에도 적어 두었다.
