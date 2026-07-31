# report — 내보내기

편성 결과를 표(행 배열)로 만든다. **파일로 떨구는 일은 하지 않는다** — 그건 `io/download.ts` 다.
덕분에 이 폴더는 브라우저 없이 테스트된다.

## 들어오는 것 / 나가는 것

```
Result + Block[]  ──▶  scheduleRows()  ──▶  unknown[][]   지원자 1명 1행
Result + Block[]  ──▶  blockRows()     ──▶  unknown[][]   블록 1개 1행 (면접위원용)
MoveLike[]        ──▶  moveRows()      ──▶  unknown[][]   수동 이동 로그
```

마스킹과 Webex 링크는 화면 상태이므로 `ReportOptions` 로 주입받는다 —
이 폴더가 `lib/mask.ts` 나 `lib/webex.ts` 를 직접 알지 않게 하려는 것이다.

## 블록이란

같은 팀이 같은 조에서 연속으로 잡힌 구간이다. **한 블록 = Webex 한 번 입장**이라
면접관에게 나가는 안내가 블록 단위다. 추출은 `core/schedule` 의 `blocksOf()` 가 한다.

## 한글이 안 깨지게

CSV 앞에 BOM 을 붙인다. 없으면 엑셀이 UTF-8 을 못 알아보고 한글이 깨진다.
그 처리는 `io/download.ts` 의 `downloadCsv()` 에 있다.

## 고치려면 어디를 보나

| 바꾸고 싶은 것 | 볼 곳 |
|---|---|
| CSV 컬럼 구성 | `index.ts` 의 각 `rows` 첫 줄 |
| 파일명 | `index.ts` 의 `scheduleFilename` · `blockFilename` |
| 다운로드 방식 · BOM | `../../io/download.ts` |
| 화면에서 부르는 입구 | `../../lib/csv.ts` |
