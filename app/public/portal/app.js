(function () {
  "use strict";

  const teams = [
    { id: "ai", name: "AI솔루션팀" },
    { id: "robot", name: "로봇응용기술팀" },
    { id: "future", name: "미래혁신팀" },
    { id: "art", name: "미술팀" },
    { id: "battery", name: "배터리기술팀" },
    { id: "production", name: "생산기술팀" },
    { id: "electrode", name: "전극기술팀" },
    { id: "process", name: "프로세스개선팀" },
  ];
  const pageSize = 25;
  const app = document.querySelector("#app");
  const teamSelect = document.querySelector("#team-select");
  const teamContext = document.querySelector("#team-context");
  const dialog = document.querySelector("#candidate-dialog");
  const form = document.querySelector("#request-form");
  const interviewerInput = document.querySelector("#interviewers");
  const interviewerError = document.querySelector("#interviewer-error");
  const cancelButton = document.querySelector("#request-cancel");
  const saveButton = document.querySelector("#request-save");
  const toast = document.querySelector("#toast");
  let toastTimer;

  /** 엑셀로 올린 명부의 출처 표시 — 지우면 샘플 명단(data/candidates.json)으로 돌아간다 */
  const ROSTER_META_KEY = "candidate-portal-roster";

  const state = {
    candidates: [],
    requests: [],
    /** { file, count, at } — 엑셀 명부를 쓰는 중일 때만. null 이면 샘플 명단 */
    roster: null,
    role: localStorage.getItem("candidate-portal-role") === "hr" ? "hr" : "team",
    teamId: localStorage.getItem("candidate-portal-team") || teams[0].id,
    selectedCandidateId: null,
    page: 1,
    filters: {
      query: "",
      education: "",
      role: "",
      major: "",
      awardStatus: "all",
      status: "all",
    },
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function uniqueValues(key) {
    return [...new Set(state.candidates.map((candidate) => candidate[key]))].sort(
      (a, b) => a.localeCompare(b, "ko"),
    );
  }

  function options(values, selected, placeholder) {
    return [
      `<option value="">${escapeHtml(placeholder)}</option>`,
      ...values.map(
        (value) =>
          `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`,
      ),
    ].join("");
  }

  function currentTeam() {
    return teams.find(({ id }) => id === state.teamId) || teams[0];
  }

  // ---------- 지원자 속성 읽기 도우미 ----------
  /* 명부가 둘이다 — 샘플(data/candidates.json)과 엑셀 업로드분(취합파일 54컬럼).
     attributes 에서 안전하게 꺼내고, 그 컬럼이 아예 없는 명부에서는 열 자체를 접는다. */

  function attrOf(candidate, name) {
    const value = candidate.attributes?.[name];
    return value === null || value === undefined || String(value).trim() === "" ? null : value;
  }

  /** 환산학점 — "3.97 / 전공 3.41" */
  function gpaOf(candidate) {
    const total = attrOf(candidate, "최종학력_환산학점");
    if (total === null) return null;
    const major = attrOf(candidate, "최종학력_전공환산학점");
    return { total: String(total), major: major === null ? null : String(major) };
  }

  /** 공인어학성적 n — "시험S 급수4(140p)" */
  function langOf(candidate, n) {
    const exam = attrOf(candidate, `공인어학성적${n}_시험명`);
    const score = attrOf(candidate, `공인어학성적${n}_점수/등급`);
    if (exam === null && score === null) return null;
    return [exam, score].filter(Boolean).join(" ");
  }

  /** 명부에 학점·어학 컬럼이 하나라도 있는가 — 있을 때만 표에 열을 편다 */
  function rosterExtras() {
    return {
      gpa: state.candidates.some((c) => gpaOf(c) !== null),
      lang: state.candidates.some((c) => langOf(c, 1) !== null),
    };
  }

  function rosterBadge() {
    return state.roster
      ? `${escapeHtml(state.roster.file)} · ${state.candidates.length.toLocaleString("ko-KR")}명`
      : `익명 지원자 ${state.candidates.length.toLocaleString("ko-KR")}명 · 샘플 명단`;
  }

  function currentRequest(candidateId) {
    return state.requests.find(
      (request) =>
        request.candidateId === candidateId && request.teamId === state.teamId,
    );
  }

  function renderHeader() {
    document.querySelectorAll("[data-role]").forEach((button) => {
      const selected = button.dataset.role === state.role;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    teamContext.hidden = state.role !== "team";
    teamSelect.innerHTML = teams
      .map(
        ({ id, name }) =>
          `<option value="${id}"${id === state.teamId ? " selected" : ""}>${escapeHtml(name)}</option>`,
      )
      .join("");
  }

  function render() {
    renderHeader();
    if (state.role === "hr") renderHr();
    else renderTeam();
  }

  function renderTeam() {
    const team = currentTeam();
    const filtered = PortalCore.filterCandidates(state.candidates, state.requests, {
      ...state.filters,
      teamId: team.id,
    });
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    app.innerHTML = `
      <section class="page" aria-labelledby="team-page-title">
        <div class="page-heading">
          <div>
            <h1 id="team-page-title">면접 희망 지원자 찾기</h1>
            <p>${escapeHtml(team.name)} 기준으로 검색하고 면접관과 함께 신청하세요.</p>
          </div>
          <div class="page-actions">
            <span class="badge badge-neutral">${rosterBadge()}</span>
            <button class="button button-secondary button-small" type="button" data-action="upload-roster" data-roster-upload>
              명단 엑셀 업로드
            </button>
            ${state.roster ? `<button class="button button-secondary button-small" type="button" data-action="reset-roster">샘플 명단으로</button>` : ""}
          </div>
        </div>
        <div class="team-layout">
          <aside class="filter-rail" aria-labelledby="filter-title">
            <div class="filter-head">
              <h2 id="filter-title">필터</h2>
              <span class="filter-count">${filtered.length.toLocaleString("ko-KR")}명</span>
            </div>
            <div class="field">
              <label for="candidate-search">검색</label>
              <input class="input" id="candidate-search" data-filter="query" value="${escapeHtml(state.filters.query)}" placeholder="이름, 전공, 학교, 수상" />
            </div>
            <div class="field">
              <label for="education-filter">최종 학력</label>
              <select class="select" id="education-filter" data-filter="education">
                ${options(uniqueValues("educationLevel"), state.filters.education, "전체 학력")}
              </select>
            </div>
            <div class="field">
              <label for="role-filter">지원 분야</label>
              <select class="select" id="role-filter" data-filter="role">
                ${options(uniqueValues("appliedRole"), state.filters.role, "전체 지원 분야")}
              </select>
            </div>
            <div class="field">
              <label for="major-filter">전공</label>
              <select class="select" id="major-filter" data-filter="major">
                ${options(uniqueValues("major"), state.filters.major, "전체 전공")}
              </select>
            </div>
            <div class="field">
              <label for="award-filter">수상 여부</label>
              <select class="select" id="award-filter" data-filter="awardStatus">
                <option value="all"${state.filters.awardStatus === "all" ? " selected" : ""}>전체</option>
                <option value="awarded"${state.filters.awardStatus === "awarded" ? " selected" : ""}>수상 경력 있음</option>
                <option value="none"${state.filters.awardStatus === "none" ? " selected" : ""}>수상 경력 없음</option>
              </select>
            </div>
            <div class="field">
              <label for="status-filter">내 팀 신청 상태</label>
              <select class="select" id="status-filter" data-filter="status">
                <option value="all"${state.filters.status === "all" ? " selected" : ""}>전체</option>
                <option value="requested"${state.filters.status === "requested" ? " selected" : ""}>신청 완료</option>
                <option value="unrequested"${state.filters.status === "unrequested" ? " selected" : ""}>미신청</option>
              </select>
            </div>
            <div class="filter-actions">
              <button class="button button-secondary" type="button" data-action="reset-filters">필터 초기화</button>
            </div>
          </aside>
          ${candidatePanel(team, filtered, visible, start, totalPages)}
        </div>
      </section>`;
  }

  /* 목록 패널만 따로 만든다 — 검색·필터·페이지 이동은 **이 부분만** 다시 그린다.
     예전에는 페이지 전체를 innerHTML 로 갈아끼웠는데, 그러면 입력 중인 <input> 노드가
     통째로 사라진다. 한글은 음절이 끝날 때마다 compositionend 가 나므로 조합 중이던
     자모가 날아가 "이상하게" 입력됐다. 노드를 살려 두면 IME 가 알아서 맞는다. */
  function candidatePanel(team, filtered, visible, start, totalPages) {
    return `
          <section class="panel" id="candidate-panel" aria-labelledby="candidate-list-title">
            <div class="panel-head">
              <div>
                <h2 id="candidate-list-title">지원자 목록</h2>
                <div class="field-help">${filtered.length.toLocaleString("ko-KR")}명 중 ${visible.length.toLocaleString("ko-KR")}명 표시</div>
              </div>
              <div class="panel-actions">
                <span class="badge badge-requested">내 팀 신청 ${state.requests.filter(({ teamId }) => teamId === team.id).length}건</span>
              </div>
            </div>
            ${
              visible.length
                ? candidateTable(visible)
                : `<div class="empty-state"><div><h3>조건에 맞는 지원자가 없습니다</h3><p>필터를 줄이거나 검색어를 바꿔 보세요.</p><button class="button button-secondary" type="button" data-action="reset-filters">필터 초기화</button></div></div>`
            }
            ${
              visible.length
                ? `<div class="table-footer">
                    <span>${start + 1}–${start + visible.length} / ${filtered.length.toLocaleString("ko-KR")}</span>
                    <div class="pagination">
                      <button class="button button-secondary button-small" type="button" data-action="previous-page"${state.page === 1 ? " disabled" : ""}>이전</button>
                      <span>${state.page} / ${totalPages}</span>
                      <button class="button button-secondary button-small" type="button" data-action="next-page"${state.page === totalPages ? " disabled" : ""}>다음</button>
                    </div>
                  </div>`
                : ""
            }
          </section>`;
  }

  /* 목록만 다시 그린다. 필터 칸(검색 input 포함)은 건드리지 않는다 */
  function renderCandidates() {
    const team = currentTeam();
    const filtered = PortalCore.filterCandidates(state.candidates, state.requests, {
      ...state.filters,
      teamId: team.id,
    });
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    const panel = document.querySelector("#candidate-panel");
    if (!panel) { renderTeam(); return; }
    panel.outerHTML = candidatePanel(team, filtered, visible, start, totalPages);

    // 필터 칸의 인원수만 따로 맞춘다 (칸 자체는 다시 그리지 않는다)
    const count = document.querySelector(".filter-count");
    if (count) count.textContent = `${filtered.length.toLocaleString("ko-KR")}명`;
  }

  function candidateTable(candidates) {
    const extras = rosterExtras();
    /* 학점·어학은 엑셀 명부에만 있다 — 없는 명부에서는 빈 열을 늘어놓지 않고 접는다 */
    const heads = [
      ["지원자", extras.gpa || extras.lang ? "22%" : "25%"],
      ["학력·전공", "14%"],
      ["지원 분야", extras.gpa || extras.lang ? "12%" : "16%"],
      ...(extras.gpa ? [["학점", "9%"]] : []),
      ...(extras.lang ? [["어학", "12%"]] : []),
      ["수상·자격증", extras.gpa || extras.lang ? "13%" : "19%"],
      ["신청 상태", extras.gpa || extras.lang ? "9%" : "12%"],
      ["작업", extras.gpa || extras.lang ? "9%" : "14%"],
    ];
    return `
      <div class="table-wrap">
        <table class="data-table">
          <caption class="sr-only">검색 및 필터 결과 지원자 목록</caption>
          <thead>
            <tr>
              ${heads.map(([label, width]) => `<th style="width: ${width}">${label}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${candidates.map((candidate) => candidateRow(candidate, extras)).join("")}
          </tbody>
        </table>
      </div>`;
  }

  function candidateRow(candidate, extras) {
    const mine = currentRequest(candidate.id);
    const otherTeams = new Set(
      state.requests
        .filter(
          ({ candidateId, teamId }) =>
            candidateId === candidate.id && teamId !== state.teamId,
        )
        .map(({ teamId }) => teamId),
    ).size;
    const status = mine
      ? `<span class="badge badge-requested">신청 완료</span>`
      : otherTeams
        ? `<span class="badge badge-joint">다른 팀 ${otherTeams}곳</span>`
        : `<span class="badge badge-neutral">미신청</span>`;
    const awards = candidate.awards.length
      ? `<strong>${escapeHtml(candidate.awards[0])}</strong>${candidate.awards.length > 1 ? `<div class="cell-secondary">외 ${candidate.awards.length - 1}건</div>` : ""}`
      : `<span class="cell-secondary">없음</span>`;
    const gpa = gpaOf(candidate);
    const gpaCell = gpa
      ? `<strong>${escapeHtml(gpa.total)}</strong>${gpa.major ? `<div class="cell-secondary">전공 ${escapeHtml(gpa.major)}</div>` : ""}`
      : `<span class="cell-secondary">—</span>`;
    const lang1 = langOf(candidate, 1);
    const lang2 = langOf(candidate, 2);
    const langCell = lang1
      ? `${escapeHtml(lang1)}${lang2 ? `<div class="cell-secondary">${escapeHtml(lang2)}</div>` : ""}`
      : `<span class="cell-secondary">—</span>`;

    return `
      <tr class="${mine ? "is-requested" : ""}">
        <td data-label="지원자">
          <div class="candidate-name">
            <span class="avatar" aria-hidden="true">${escapeHtml(candidate.id.slice(-2))}</span>
            <span><strong>${escapeHtml(candidate.name)}</strong><span>${escapeHtml(candidate.id)} · ${escapeHtml(candidate.school)}</span></span>
          </div>
        </td>
        <td data-label="학력·전공"><strong>${escapeHtml(candidate.educationLevel)}</strong><div class="cell-secondary">${escapeHtml(candidate.major)}</div></td>
        <td data-label="지원 분야">${escapeHtml(candidate.appliedRole)}</td>
        ${extras.gpa ? `<td data-label="학점">${gpaCell}</td>` : ""}
        ${extras.lang ? `<td data-label="어학">${langCell}</td>` : ""}
        <td data-label="수상·자격증">${awards}</td>
        <td data-label="신청 상태">${status}</td>
        <td data-label="작업"><button class="button ${mine ? "button-secondary" : "button-primary"} button-small" type="button" data-action="open-candidate" data-candidate-id="${candidate.id}" aria-label="${escapeHtml(candidate.name)} 상세 및 면접 신청">${mine ? "보기" : "신청"}</button></td>
      </tr>`;
  }

  function renderHr() {
    const exportedAt = new Date().toISOString();
    const payload = PortalCore.buildSchedulerExport(
      state.candidates,
      state.requests,
      exportedAt,
    );
    const joint = payload.apps.filter(({ teams: appliedTeams }) => appliedTeams.length > 1);
    const teamCounts = teams.map((team) => {
      const requests = state.requests.filter(({ teamId }) => teamId === team.id);
      return { ...team, requests };
    });
    const maxCount = Math.max(1, ...teamCounts.map(({ requests }) => requests.length));

    app.innerHTML = `
      <section class="page" aria-labelledby="hr-page-title">
        <div class="page-heading">
          <div>
            <h1 id="hr-page-title">면접 신청 취합 현황</h1>
            <p>팀별 회신 엑셀 없이 현재 신청과 복수 팀 선택을 바로 확인합니다.</p>
          </div>
          <button class="button button-primary" type="button" data-action="download-json"${state.requests.length ? "" : " disabled"}>scheduler-input.json 다운로드</button>
        </div>
        <div class="metrics-grid">
          ${metricCard("신청 지원자", payload.meta.candidateCount, "중복을 합친 고유 지원자")}
          ${metricCard("면접 신청", payload.meta.requestCount, "팀-지원자 신청 건수")}
          ${metricCard("복수 팀 지원자", joint.length, "2개 이상 팀이 선택")}
          ${metricCard("참여 팀", payload.meta.teamCount, `전체 ${teams.length}개 팀`)}
        </div>
        <div class="hr-grid">
          <div class="stack">
            <section class="panel" aria-labelledby="team-status-title">
              <div class="panel-head"><h2 id="team-status-title">팀별 신청 현황</h2><span class="badge badge-neutral">${payload.meta.requestCount}건</span></div>
              <div class="team-status-list">
                ${teamCounts
                  .map(({ name, requests }) => {
                    const latest = requests
                      .map(({ updatedAt }) => updatedAt)
                      .sort()
                      .at(-1);
                    return `<div class="team-status-row">
                      <div><strong>${escapeHtml(name)}</strong><div class="progress-track" aria-hidden="true"><div class="progress-bar" style="width: ${(requests.length / maxCount) * 100}%"></div></div></div>
                      <span>${requests.length}건</span>
                      <span class="cell-secondary">${latest ? formatDate(latest) : "아직 신청 없음"}</span>
                    </div>`;
                  })
                  .join("")}
              </div>
            </section>
            <section class="panel" aria-labelledby="joint-title">
              <div class="panel-head"><h2 id="joint-title">복수 팀 신청</h2><span class="badge badge-joint">${joint.length}명</span></div>
              ${
                joint.length
                  ? `<div class="joint-list">${joint
                      .map(
                        (candidate) => `<div class="joint-row">
                          <div><strong>${escapeHtml(candidate.name)}</strong><div class="cell-secondary">${escapeHtml(candidate.id)} · ${escapeHtml(candidate.teams.join(", "))}</div></div>
                          <span class="badge badge-joint">${candidate.teams.length}개 팀</span>
                        </div>`,
                      )
                      .join("")}</div>`
                  : `<div class="empty-state"><div><h3>아직 복수 팀 신청이 없습니다</h3><p>같은 지원자를 두 팀 이상이 신청하면 여기에 표시됩니다.</p></div></div>`
              }
            </section>
          </div>
          <section class="panel" aria-labelledby="json-title">
            <div class="panel-head">
              <div><h2 id="json-title">일정 편성 JSON</h2><div class="field-help">기존 프로젝트와는 이 파일 계약으로만 연결합니다.</div></div>
              <span class="badge badge-neutral">v${payload.schemaVersion}</span>
            </div>
            <div style="padding: var(--space-5)">
              <pre class="json-preview" id="json-preview">${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
              ${state.requests.length ? "" : `<p class="field-help">신청이 한 건 이상 있어야 다운로드할 수 있습니다.</p>`}
            </div>
          </section>
        </div>
      </section>`;
  }

  function metricCard(label, value, note) {
    return `<div class="metric-card"><div class="metric-label">${escapeHtml(label)}</div><div class="metric-value">${Number(value).toLocaleString("ko-KR")}</div><div class="metric-note">${escapeHtml(note)}</div></div>`;
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("ko-KR", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  }

  /**
   * 상세 드로어의 항목 목록 — 명부에 있는 것만 편다.
   * 샘플 명단은 5~6칸, 취합파일 명부는 인적·지원·학력·어학까지 20여 칸이 나온다.
   */
  function detailGroups(candidate) {
    const a = (name) => attrOf(candidate, name);
    const date = (v) => (v === null ? null : String(PortalCore.excelDate(v)));
    const lang = (n) => {
      const parts = [a(`공인어학성적${n}_언어`), a(`공인어학성적${n}_시험명`), a(`공인어학성적${n}_점수/등급`)].filter(Boolean);
      const got = date(a(`공인어학성적${n}_취득일자`));
      return parts.length ? parts.join(" ") + (got ? ` (${got})` : "") : null;
    };
    const groups = [
      ["기본 정보", [
        ["지원자 번호", candidate.id],
        ["생년월일", date(a("생년월일"))],
        ["나이", a("나이")],
        ["성별", a("성별")],
        ["국적", a("국적")],
        ["병역", a("병역구분") ? [a("병역구분"), a("계급")].filter(Boolean).join(" · ") : null],
        ["복무 종료일", date(a("복무 종료일"))],
      ]],
      ["지원 정보", [
        ["1지망 조직", a("1지망_조직")],
        ["지원 분야", candidate.appliedRole],
        ["희망 지역", a("1지망_지역")],
        ["R&D 구분", a("R&D/N-R&D")],
        ["직무 코드", a("직무")],
        ["1차 서류", a("1차서류 결과")],
        ["이전 지원 횟수", a("이전 지원 전체 횟수")],
        ["연구 분야", a("연구분야")],
      ]],
      ["학력", [
        ["최종 학력", candidate.educationLevel],
        ["학교", candidate.school],
        ["전공", candidate.major],
        ["복수/부전공", a("최종학력_복수/부전공명")],
        ["졸업 구분", a("최종학력_졸업구분")],
        ["졸업일", date(a("최종학력_졸업일"))],
        ["환산 학점", a("최종학력_환산학점")],
        ["전공 학점", a("최종학력_전공환산학점")],
        ["지도교수", a("지도교수")],
      ]],
      ["어학·자격·수상", [
        ["어학 1", lang(1)],
        ["어학 2", lang(2)],
        ["수상·자격증", candidate.awards.length ? candidate.awards.join(", ") : null],
      ]],
      ["기타", [
        ["타겟랩", a("타겟랩여부")],
        ["LG Aimers", a("LG Aimers")],
        ["러브지니", a("러브지니")],
        ["보훈청 추천", a("보훈청 추천")],
      ]],
    ];
    return groups
      .map(([title, items]) => [title, items.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")])
      .filter(([, items]) => items.length > 0);
  }

  function openCandidate(candidateId) {
    const candidate = state.candidates.find(({ id }) => id === candidateId);
    if (!candidate) return;
    const request = currentRequest(candidateId);
    state.selectedCandidateId = candidateId;
    document.querySelector("#candidate-detail").innerHTML = `
      <div class="detail-hero">
        <span class="avatar" aria-hidden="true">${escapeHtml(candidate.id.slice(-2))}</span>
        <div><h3>${escapeHtml(candidate.name)}</h3><p>${escapeHtml(candidate.id)} · ${escapeHtml(candidate.school)}</p></div>
      </div>
      ${detailGroups(candidate)
        .map(
          ([title, items]) => `
        <div class="detail-section">
          <h4 class="detail-section-title">${escapeHtml(title)}</h4>
          <dl class="detail-grid">
            ${items
              .map(([label, value]) => `<div class="detail-item"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd></div>`)
              .join("")}
          </dl>
        </div>`,
        )
        .join("")}`;
    document.querySelector("#request-team-name").textContent =
      `${currentTeam().name} 면접 신청`;
    interviewerInput.value = request?.interviewers.join(", ") || "";
    interviewerInput.removeAttribute("aria-invalid");
    interviewerError.hidden = true;
    cancelButton.hidden = !request;
    saveButton.textContent = request ? "신청 내용 수정" : "면접 신청 저장";
    dialog.showModal();
    document.querySelector("#dialog-title").focus();
  }

  async function saveRequest(event) {
    event.preventDefault();
    const candidate = state.candidates.find(
      ({ id }) => id === state.selectedCandidateId,
    );
    if (!candidate) return;
    const team = currentTeam();

    try {
      const incoming = {
        candidateId: candidate.id,
        teamId: team.id,
        teamName: team.name,
        interviewers: interviewerInput.value.split(","),
        updatedAt: new Date().toISOString(),
      };
      const next = PortalCore.upsertRequest(state.requests, incoming);
      const saved = next.find(
        ({ candidateId, teamId }) =>
          candidateId === candidate.id && teamId === team.id,
      );
      saveButton.disabled = true;
      saveButton.textContent = "저장 중…";
      await PortalStorage.putRequest(saved);
      state.requests = next;
      dialog.close();
      render();
      showToast(`${candidate.name}을(를) ${team.name} 면접 대상으로 저장했습니다.`);
    } catch (error) {
      interviewerInput.setAttribute("aria-invalid", "true");
      interviewerError.textContent =
        error?.message || "신청을 저장하지 못했습니다. 다시 시도해 주세요.";
      interviewerError.hidden = false;
      interviewerInput.focus();
    } finally {
      saveButton.disabled = false;
    }
  }

  async function cancelRequest() {
    const candidate = state.candidates.find(
      ({ id }) => id === state.selectedCandidateId,
    );
    if (!candidate || !currentRequest(candidate.id)) return;

    try {
      cancelButton.disabled = true;
      await PortalStorage.deleteRequest(candidate.id, state.teamId);
      state.requests = PortalCore.removeRequest(
        state.requests,
        candidate.id,
        state.teamId,
      );
      dialog.close();
      render();
      showToast(`${candidate.name}의 ${currentTeam().name} 신청을 취소했습니다.`);
    } catch (error) {
      interviewerError.textContent =
        error?.message || "신청을 취소하지 못했습니다. 다시 시도해 주세요.";
      interviewerError.hidden = false;
    } finally {
      cancelButton.disabled = false;
    }
  }

  function downloadJson() {
    if (!state.requests.length) return;
    const payload = PortalCore.buildSchedulerExport(
      state.candidates,
      state.requests,
      new Date().toISOString(),
    );
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: "application/json;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "scheduler-input.json";
    link.click();
    URL.revokeObjectURL(link.href);
    showToast("일정 편성용 JSON을 내려받았습니다.");
  }

  function showToast(message, isError = false) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle("is-error", isError);
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function clearFilters() {
    state.filters = {
      query: "",
      education: "",
      role: "",
      major: "",
      awardStatus: "all",
      status: "all",
    };
    state.page = 1;
  }

  function resetFilters() {
    clearFilters();
    renderTeam();
  }

  // ---------- 명단 엑셀 업로드 ----------
  /* 취합파일.xlsx 를 그대로 놓으면 그 명부로 갈아탄다. 브라우저 저장소(candidates)에 남아
     새로고침해도 유지되고, ② 편성 앱의 신청 경로가 같은 저장소를 읽는다. */

  const rosterInput = document.createElement("input");
  rosterInput.type = "file";
  rosterInput.accept = ".xlsx";
  rosterInput.hidden = true;
  document.body.append(rosterInput);
  rosterInput.addEventListener("change", () => {
    const file = rosterInput.files?.[0];
    rosterInput.value = "";
    if (file) void importRoster(file);
  });

  async function importRoster(file) {
    try {
      const grid = await PortalXlsx.readGrid(await file.arrayBuffer());
      const { candidates, warnings } = PortalCore.candidatesFromGrid(grid);
      await PortalStorage.replaceCandidates(candidates);
      state.roster = { file: file.name, count: candidates.length, at: new Date().toISOString() };
      localStorage.setItem(ROSTER_META_KEY, JSON.stringify(state.roster));
      state.candidates = candidates;
      clearFilters();
      render();
      showToast(
        `${file.name} — 지원자 ${candidates.length.toLocaleString("ko-KR")}명을 불러왔습니다` +
          (warnings.length ? ` (경고 ${warnings.length}건)` : ""),
      );
    } catch (error) {
      showToast(error?.message || "엑셀을 읽지 못했습니다.", true);
    }
  }

  async function resetRoster() {
    try {
      await PortalStorage.clearCandidates();
      localStorage.removeItem(ROSTER_META_KEY);
      state.roster = null;
      state.candidates = await fetchSampleCandidates();
      clearFilters();
      render();
      showToast("샘플 명단으로 되돌렸습니다.");
    } catch (error) {
      showToast(error?.message || "명단을 되돌리지 못했습니다.", true);
    }
  }

  function fetchSampleCandidates() {
    return fetch("data/candidates.json").then((response) => {
      if (!response.ok) throw new Error("지원자 데이터를 불러오지 못했습니다.");
      return response.json();
    });
  }

  function createDemoRequests() {
    return [
      ["C-001", "ai", "김면접"],
      ["C-001", "robot", "정면접"],
      ["C-009", "ai", "박면접"],
      ["C-009", "future", "강면접"],
      ["C-017", "ai", "이면접"],
      ["C-017", "battery", "송면접"],
      ["C-028", "production", "오면접"],
      ["C-037", "art", "임면접"],
      ["C-046", "electrode", "신면접"],
      ["C-046", "process", "문면접"],
      ["C-055", "robot", "윤면접"],
      ["C-064", "future", "조면접"],
      ["C-369", "ai", "최면접"],
      ["C-369", "battery", "한면접"],
      ["C-458", "process", "배면접"],
    ].map(([candidateId, teamId, interviewer], index) => ({
      candidateId,
      teamId,
      teamName: teams.find(({ id }) => id === teamId).name,
      interviewers: [interviewer],
      updatedAt: new Date(Date.now() - index * 240_000).toISOString(),
    }));
  }

  async function addDemoRequests(requests) {
    if (localStorage.getItem("candidate-portal-demo-seed") === "2") {
      return requests;
    }
    const existing = new Set(
      requests.map(({ candidateId, teamId }) => `${candidateId}::${teamId}`),
    );
    const added = createDemoRequests().filter(
      ({ candidateId, teamId }) => !existing.has(`${candidateId}::${teamId}`),
    );
    await Promise.all(added.map(PortalStorage.putRequest));
    localStorage.setItem("candidate-portal-demo-seed", "2");
    return [...requests, ...added];
  }

  function applySearch(value) {
    state.filters.query = value;
    state.page = 1;
    renderCandidates();
  }

  document.querySelectorAll("[data-role]").forEach((button) => {
    button.addEventListener("click", () => {
      state.role = button.dataset.role;
      localStorage.setItem("candidate-portal-role", state.role);
      render();
      app.focus({ preventScroll: true });
    });
  });

  document.querySelector(".role-tabs").addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = [...document.querySelectorAll("[data-role]")];
    const current = tabs.indexOf(document.activeElement);
    const target =
      event.key === "Home"
        ? tabs[0]
        : event.key === "End"
          ? tabs.at(-1)
          : tabs[
              (current +
                (event.key === "ArrowRight" ? 1 : -1) +
                tabs.length) %
                tabs.length
            ];
    event.preventDefault();
    target.click();
    target.focus();
  });

  teamSelect.addEventListener("change", () => {
    state.teamId = teamSelect.value;
    state.page = 1;
    localStorage.setItem("candidate-portal-team", state.teamId);
    render();
  });

  app.addEventListener("input", (event) => {
    if (!event.target.matches('input[data-filter="query"]')) return;
    if (event.isComposing) return;
    applySearch(event.target.value);
  });

  app.addEventListener("compositionend", (event) => {
    if (!event.target.matches('input[data-filter="query"]')) return;
    applySearch(event.target.value);
  });

  app.addEventListener("change", (event) => {
    if (!event.target.matches("select[data-filter]")) return;
    state.filters[event.target.dataset.filter] = event.target.value;
    state.page = 1;
    // 목록만 다시 그린다 — 옆에서 검색어를 치던 중이어도 그 입력이 안 끊긴다
    renderCandidates();
  });

  app.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]");
    if (!action) return;
    if (action.dataset.action === "reset-filters") resetFilters();
    if (action.dataset.action === "upload-roster") rosterInput.click();
    if (action.dataset.action === "reset-roster") void resetRoster();
    if (action.dataset.action === "open-candidate") {
      openCandidate(action.dataset.candidateId);
    }
    if (action.dataset.action === "previous-page") {
      state.page -= 1;
      renderCandidates();
    }
    if (action.dataset.action === "next-page") {
      state.page += 1;
      renderCandidates();
    }
    if (action.dataset.action === "download-json") downloadJson();
  });

  form.addEventListener("submit", saveRequest);
  cancelButton.addEventListener("click", cancelRequest);
  document.querySelector("#dialog-close").addEventListener("click", () => dialog.close());
  document.querySelector("#dialog-dismiss").addEventListener("click", () => dialog.close());

  /* 시작 — 엑셀로 올린 명부가 저장소에 있으면 그것을, 없으면 샘플(data/candidates.json)을 쓴다 */
  Promise.all([
    PortalStorage.listCandidates().catch(() => []),
    PortalStorage.listRequests(),
  ])
    .then(async ([stored, requests]) => {
      if (stored.length) {
        state.candidates = stored;
        try {
          state.roster = JSON.parse(localStorage.getItem(ROSTER_META_KEY)) || { file: "엑셀 명부", count: stored.length };
        } catch {
          state.roster = { file: "엑셀 명부", count: stored.length };
        }
      } else {
        state.candidates = await fetchSampleCandidates();
      }
      state.requests = await addDemoRequests(requests);
      render();
    })
    .catch((error) => {
      app.innerHTML = `<section class="page"><div class="error-state" role="alert"><div><h3>데모를 시작하지 못했습니다</h3><p>${escapeHtml(error?.message || "로컬 서버에서 다시 열어 주세요.")}</p></div></div></section>`;
      showToast("데모를 시작하지 못했습니다.", true);
    });
})();
