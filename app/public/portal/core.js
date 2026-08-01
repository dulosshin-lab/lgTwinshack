(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PortalCore = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const collator = new Intl.Collator("en");

  function normalize(value) {
    return String(value ?? "").trim().toLocaleLowerCase("ko");
  }

  function requestKey(request) {
    return `${request.candidateId}::${request.teamId}`;
  }

  function filterCandidates(candidates, requests, filters = {}) {
    const requested = new Set(
      requests
        .filter(({ teamId }) => !filters.teamId || teamId === filters.teamId)
        .map(({ candidateId }) => candidateId),
    );
    const query = normalize(filters.query);
    const major = normalize(filters.major);

    return candidates
      .filter((candidate) => {
        const haystack = normalize(
          [
            candidate.id,
            candidate.name,
            candidate.school,
            candidate.educationLevel,
            candidate.major,
            candidate.appliedRole,
            ...(candidate.awards || []),
          ].join(" "),
        );
        const hasRequest = requested.has(candidate.id);

        return (
          (!query || haystack.includes(query)) &&
          (!filters.education ||
            candidate.educationLevel === filters.education) &&
          (!filters.role || candidate.appliedRole === filters.role) &&
          (!major || normalize(candidate.major).includes(major)) &&
          (!filters.awardStatus ||
            filters.awardStatus === "all" ||
            (filters.awardStatus === "awarded" &&
              candidate.awards?.length > 0) ||
            (filters.awardStatus === "none" &&
              !candidate.awards?.length)) &&
          (!filters.status ||
            filters.status === "all" ||
            (filters.status === "requested" && hasRequest) ||
            (filters.status === "unrequested" && !hasRequest))
        );
      })
      .sort((a, b) => collator.compare(a.id, b.id));
  }

  function upsertRequest(requests, incoming) {
    const interviewers = [
      ...new Set((incoming.interviewers || []).map((name) => name.trim())),
    ].filter(Boolean);
    if (!interviewers.length) {
      throw new Error("면접관을 한 명 이상 입력해 주세요.");
    }

    const next = {
      ...incoming,
      interviewers,
    };
    return [
      ...requests.filter((request) => requestKey(request) !== requestKey(next)),
      next,
    ];
  }

  function removeRequest(requests, candidateId, teamId) {
    const key = `${candidateId}::${teamId}`;
    return requests.filter((request) => requestKey(request) !== key);
  }

  function buildSchedulerExport(candidates, requests, exportedAt) {
    const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
    const grouped = new Map();

    for (const request of requests) {
      const candidate = byId.get(request.candidateId);
      if (!candidate) continue;
      if (!grouped.has(candidate.id)) {
        grouped.set(candidate.id, { candidate, requests: [] });
      }
      grouped.get(candidate.id).requests.push(request);
    }

    const apps = [...grouped.values()]
      .sort((a, b) => collator.compare(a.candidate.id, b.candidate.id))
      .map(({ candidate, requests: candidateRequests }) => {
        const teams = [...new Set(candidateRequests.map(({ teamName }) => teamName))]
          .sort(collator.compare);
        const interviewers = [
          ...new Set(
            candidateRequests.flatMap(({ interviewers: names }) => names),
          ),
        ].sort(collator.compare);
        const iv = candidateRequests
          .flatMap(({ teamName, interviewers: names }) =>
            names.map((name) => ({ t: teamName, n: name })),
          )
          .sort(
            (a, b) =>
              collator.compare(a.t, b.t) || collator.compare(a.n, b.n),
          );

        return {
          id: candidate.id,
          name: candidate.name,
          edu: candidate.educationLevel,
          teams,
          interviewers,
          iv,
          attrs: {
            최종학력_주전공: candidate.major,
            "1지망_직무": candidate.appliedRole,
          },
        };
      });

    return {
      schemaVersion: "1.0",
      exportedAt,
      meta: {
        candidateCount: apps.length,
        requestCount: requests.length,
        teamCount: new Set(requests.map(({ teamId }) => teamId)).size,
      },
      apps,
    };
  }

  // ---------- 엑셀 명부 → 지원자 목록 ----------
  /* 취합파일.xlsx(또는 지원자 컬럼을 가진 회신 파일)를 포털 지원자 모양으로 바꾼다.
     규칙은 편성 앱의 ingest 와 같다 — '지원자 번호' 가 있는 가장 아래 헤더 행을 찾고,
     같은 컬럼명이 여러 번 나오면 첫 등장이 이긴다. */

  const KEY_COLUMN = "지원자 번호";
  /** 최종학력_학교유형 코드 → 학력 (편성 앱 core/resolve 의 CRS 와 같다) */
  const COURSE = { 과정1: "학사", 과정2: "석사", 과정3: "박사" };

  /** '지원자 번호' 가 있는 행 중 가장 아래(0-indexed) — 위쪽 그룹 헤더를 피한다 */
  function findHeaderRow(rows, maxRows = 8) {
    let found = -1;
    for (let r = 0; r < Math.min(maxRows, rows.length); r++) {
      if (rows[r].some((v) => typeof v === "string" && v.trim() === KEY_COLUMN)) found = r;
    }
    return found;
  }

  /** 엑셀 날짜 일련값(1900 기준) → 'YYYY-MM-DD'. 날짜로 볼 수 없으면 그대로 돌려준다 */
  function excelDate(value) {
    if (typeof value !== "number" || value < 10000 || value > 80000) return value;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  }

  /**
   * 값 격자(xlsx-lite 의 readGrid 결과) → { candidates, warnings }.
   *
   * 지원자 필드 대응:
   *   id             ← 지원자 번호        name  ← 한글성명
   *   educationLevel ← 최종학력_학교유형 (과정1/2/3 → 학사/석사/박사)
   *   major·school   ← 최종학력_주전공 · 최종학력_학교명
   *   appliedRole    ← 1지망_직무         awards ← 자격증1~3_자격증명
   *   attributes     ← 그 행의 나머지 전 컬럼 (상세 화면이 그대로 보여준다)
   */
  function candidatesFromGrid(grid) {
    const rows = grid.rows || [];
    const hr = findHeaderRow(rows);
    if (hr < 0) throw new Error(`헤더 행('${KEY_COLUMN}')을 찾지 못했습니다 — 취합파일 형식인지 확인해 주세요`);

    const cols = new Map();               // 컬럼명 → 열 번호 (첫 등장이 이긴다)
    rows[hr].forEach((v, c) => {
      if (typeof v === "string" && v.trim() !== "" && !cols.has(v.trim())) cols.set(v.trim(), c);
    });
    const at = (row, name) => {
      const c = cols.get(name);
      return c === undefined ? null : (row[c] ?? null);
    };

    const warnings = [];
    const candidates = [];
    const seen = new Set();
    for (let r = hr + 1; r < rows.length; r++) {
      const row = rows[r];
      const rawId = at(row, KEY_COLUMN);
      if (rawId === null || String(rawId).trim() === "") continue;
      const id = String(rawId).trim();
      if (seen.has(id)) { warnings.push(`중복 지원자 번호 ${id} — 먼저 나온 행을 씁니다`); continue; }
      seen.add(id);

      const attributes = {};
      for (const [name, c] of cols) {
        const v = row[c];
        if (v !== null && v !== undefined && String(v).trim() !== "") attributes[name] = v;
      }
      const course = at(row, "최종학력_학교유형");
      const awards = ["자격증1_자격증명", "자격증2_자격증명", "자격증3_자격증명"]
        .map((n) => at(row, n))
        .filter((v) => v !== null && String(v).trim() !== "")
        .map(String);

      candidates.push({
        id,
        name: String(at(row, "한글성명") ?? `지원자 ${id}`),
        educationLevel: COURSE[String(course)] || String(course ?? "미상"),
        major: at(row, "최종학력_주전공") ? String(at(row, "최종학력_주전공")) : "미상",
        appliedRole: at(row, "1지망_직무") ? String(at(row, "1지망_직무")) : "미상",
        school: at(row, "최종학력_학교명") ? String(at(row, "최종학력_학교명")) : "미상",
        awards,
        attributes,
      });
    }
    if (!candidates.length) throw new Error("지원자 행을 한 명도 읽지 못했습니다");
    return { candidates, warnings };
  }

  return {
    filterCandidates,
    upsertRequest,
    removeRequest,
    buildSchedulerExport,
    findHeaderRow,
    candidatesFromGrid,
    excelDate,
  };
});
