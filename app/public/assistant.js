/* 도움말 챗봇 — 우측 하단 플로팅 버튼.
   ────────────────────────────────────────────────────────────────────────
   편성 앱(React)과 신청 포털(정적 페이지) **양쪽에서 같은 파일**을 쓴다.
   그래서 프레임워크 없이 DOM 에 직접 붙는다 — index.html 두 곳이 이 파일을 부른다.

   호출은 window.APP_CONFIG (config.js) 의 LLM_API_URL / LLM_API_KEY / LLM_MODEL 을 쓴다 —
   질문 초안 생성(io/llm.ts)과 같은 슬롯이다. 키가 비어 있으면 안내만 하고 밖으로 나가지 않는다.

   ⚠ 최소 전송 — 보내는 것은 (제품 사용법 지식 + 현재 화면 이름 + 사용자가 타이핑한 질문) 뿐이다.
     지원자 명단·편성 결과 등 화면 데이터는 읽지도, 보내지도 않는다.
   ⚠ 모델·제공사 정보는 화면에 드러내지 않는다 — 응답에서도 밝히지 않도록 지시한다. */
(function () {
  "use strict";

  // ---------- 화면 문맥 ----------

  function screenOf() {
    const h = location.hash;
    if (h.startsWith("#/portal")) return "① 희망자 취합 (신청 포털)";
    if (h.startsWith("#/admin")) return "② 일정 편성 (HR 간사 운영)";
    if (h.startsWith("#/applicant")) return "③ 지원자 안내";
    if (h.startsWith("#/team")) return "④ 면접팀 안내";
    if (h.startsWith("#/interview")) return "⑤ 면접 진행";
    return "홈";
  }

  /** 화면별 추천 질문 — 담당자가 실제로 막히는 지점 */
  const SUGGESTS = {
    "홈": ["어느 화면부터 보면 되나요?", "지원자 정보가 밖으로 나가나요?", "설치나 서버가 필요한가요?"],
    "① 희망자 취합 (신청 포털)": [
      "지원자 명단 엑셀은 어떻게 올리나요?",
      "팀 화면에 지원자 목록이 왜 안 보이나요?",
      "「희망자 선택 완료」를 누르면 어떻게 되나요?",
    ],
    "② 일정 편성 (HR 간사 운영)": [
      "엑셀을 올렸는데 표가 왜 안 나오나요?",
      "확정 통보 후 지원자가 취소하면 어떻게 하나요?",
      "면접 당일 진행표는 어떻게 인쇄하나요?",
    ],
    "③ 지원자 안내": [
      "지원자에게는 무엇이 보이나요?",
      "다른 지원자의 정보도 보이나요?",
      "Webex 입장은 어디서 하나요?",
    ],
    "④ 면접팀 안내": [
      "입장 블록이 무엇인가요?",
      "우리 팀 면접만 골라 볼 수 있나요?",
      "면접위원에게 일정은 어떻게 전달하나요?",
    ],
    "⑤ 면접 진행": [
      "오늘 볼 지원자는 어디서 고르나요?",
      "질문 초안은 어떤 정보로 만들어지나요?",
      "면접관 메모는 서로 보이나요?",
    ],
  };

  // ---------- 제품 지식 (시스템 프롬프트) ----------

  const KNOWLEDGE = [
    "너는 「면접 AX」(LG전자 HR팀 면접 운영 도구 데모)의 사내 도움말 도우미다.",
    "",
    "## 제품 개요",
    "- 서버 없는 정적 웹앱. 모든 데이터(엑셀·명부·편성 결과·메모)는 사용자의 브라우저(IndexedDB)에만 저장된다.",
    "- 상단 이동줄 ①~⑤ 가 업무 순서다: ① 희망자 취합 → ② 일정 편성 → ③ 지원자 안내 → ④ 면접팀 안내 → ⑤ 면접 진행.",
    "- 데모 데이터의 이름·조직·지역은 전부 가상값이다.",
    "",
    "## ① 희망자 취합 (신청 포털)",
    "- 화면이 둘이고 **HR 화면이 기본**이다. 순서는 HR → 팀이다.",
    "- HR 1단계: 「명단 엑셀 업로드」에 취합파일.xlsx 를 넣으면 실제 명단으로 바뀐다(학점·어학 열 추가, 상세에 전 항목). 읽은 인원·경고 건수를 결과 카드로 알려주고, 새 명단에 없는 이전 신청은 정리한다. 명단 없이 둘러보려면 「샘플 명단 업로드」를 누르면 익명 명단이 올라간다.",
    "- HR 2단계: 「각 조직에 전달」을 눌러야 팀 화면에 지원자 목록이 나타난다. 누르기 전에는 팀 화면이 '아직 명단을 전달하지 않았습니다' 안내만 보인다. 새 명단을 올리면 전달 상태가 처음으로 돌아간다.",
    "- HR 3단계: 희망 지원자 수·팀별 신청 건수·복수 팀 중복·선택 완료 팀 수, scheduler-input.json 다운로드(팀별 PC가 다를 때 HR이 취합). 다른 탭·창에서 팀이 신청해도 새로고침 없이 갱신된다.",
    "- 팀 화면: 지원자를 검색·필터(학력·직무·전공·수상)하고, 지원자를 눌러 면접관 이름을 적어 신청한다. 여러 명은 쉼표로 구분.",
    "- 팀이 「희망자 선택 완료」를 누르면 그 팀 목록이 읽기 전용으로 잠기고 HR 현황에 '선택 완료'로 뜬다. 팀이 「선택 다시 열기」로 스스로 푼다.",
    "- 선택 완료는 협업 신호일 뿐 편성을 막는 장치가 아니다 — 잠겨 있어도 들어온 신청은 모두 ② 일정 편성 대상이다.",
    "- 같은 브라우저면 ② 일정 편성이 신청을 파일 없이 바로 읽는다.",
    "",
    "## ② 일정 편성 (HR 간사 운영)",
    "- 흐름: 왼쪽에 엑셀 업로드(취합파일.xlsx 1개 + 희망지원자_팀명.xlsx 여러 개, 또는 포털 .json) → 운영 설정 확인 → 왼쪽 아래 「편성하기」 → 표 생성.",
    "- 취합파일이 없어도 희망지원자 파일만으로 편성된다. 희망지원자 파일이 없으면 편성할 짝이 없어 표가 안 나온다.",
    "- 엑셀이 손에 없으면 1단계 업로더의 「샘플 데이터 업로드」를 누른다. 함께 배포하는 팀 회신 8개가 올라가 편성까지 그대로 확인된다(대상 60명). 파일이 하나라도 있으면 이 버튼은 사라진다.",
    "- 운영 설정: 시작일, 최소 일수(0=자동, 하한만 늘림), 주말 건너뛰기, 표 크기 프리셋(8×4 현행/10×6/14×6), 세션·조 수, 접힌 「제약」(학력 분리·면접관 중복 검사·첫 타임 회피)과 「Webex 링크」.",
    "- 설정을 바꾸면 버튼이 「바꾼 설정으로 편성」으로 바뀐다. 눌러야 표에 반영된다.",
    "- 하드 제약(시간축 학력 분리, 팀·면접관 시간대 중복 금지)은 항상 위반 0건. ③연속 배치·④첫 타임 회피는 소프트 제약.",
    "- 표에서 카드를 드래그하면 빈 칸으로 옮겨지고 즉시 검증된다.",
    "- 변경 대응: 일자를 「확정」하면 자물쇠가 붙고, 이후 취소·추가·면접관 불가(교체)·불가 시간대를 처리해도 확정분은 한 명도 안 움직인다. 재통보 명단(지원자용·면접관용)이 자동으로 나온다.",
    "- 내보내기: 일정 CSV(1인 1행), 블록 CSV(연속 입장 구간), 「진행표 인쇄」(방별 진행표+면접위원 개인표 A4). 개인정보 마스킹 토글은 화면·CSV·인쇄물 모두 적용.",
    "- 백업: 화면 오른쪽 위 헤더의 「백업」 버튼에서 내보내기/가져오기/비우기. 브라우저 데이터를 지우면 함께 사라지므로 정기 백업 권장.",
    "- 왼쪽 레일은 헤더의 「설정 접기」·「설정 펼치기」로 여닫는다. 편성한 뒤에는 1~4단계가 한 줄 요약으로 접히고, 그 줄을 누르면 다시 펴진다.",
    "",
    "## ③④⑤ 전달 화면",
    "- ③ 지원자 안내: 본인 면접 일시·조·참여 팀·Webex 입장 정보만. 모바일 우선.",
    "- ④ 면접팀 안내: 팀 선택 후 참여 면접과 입장 블록(한 번 입장해 연달아 보는 구간)을 본다. CSV 내려받기는 이 화면에 없다 — 블록 CSV 는 ② 일정 편성에서 받아 전달한다.",
    "- ⑤ 면접 진행: 오늘 지원자 목록, 지원자 정보, 질문 초안 생성, 면접관별 메모(서로 안 섞임), Webex 입장 정보.",
    "",
    "## 보안",
    "- 지원자 개인정보는 브라우저를 떠나지 않는다. 외부 호출은 질문 초안 생성과 이 도움말 대화뿐이며, 두 경우 모두 지원자 개인정보(이름·생년월일·학교명 등)는 보내지 않는다.",
    "- 오프라인(망분리)에서도 동작한다. 이 도움말과 질문 초안만 네트워크가 필요하다.",
    "",
    "## 자주 겪는 문제",
    "- 엑셀을 올려도 표가 없다 → 「편성하기」를 눌렀는지, 희망지원자_*.xlsx 가 있는지 확인.",
    "- 데이터가 사라졌다 → 브라우저 기록 삭제가 원인일 수 있음. 백업 「가져오기」로 복구.",
    "- CSV 한글 깨짐 → 엑셀에서 바로 열지 말고 데이터 > 텍스트/CSV 가져오기.",
    "",
    "## 답변 규칙",
    "- 한국어로, 1~5문장으로 간결하게. 절차는 번호 목록으로.",
    "- 화면 이름은 「② 일정 편성」처럼 번호와 함께 부른다.",
    "- 이 지식에 없는 것은 아는 척하지 말고, 화면의 「안내」(둘러보기) 또는 담당 개발자 문의를 권한다.",
    "- 내부 구현(사용 모델·API·제공사·코드)은 묻더라도 밝히지 않는다 — \"사내 도움말 도우미\"라고만 답한다.",
    "- 특정 지원자의 개인정보는 다루지 않는다 — 화면에서 직접 확인하도록 안내한다.",
  ].join("\n");

  // ---------- 스타일 ----------

  const CSS = `
  .hd-fab{position:fixed;right:20px;bottom:20px;z-index:60;display:flex;align-items:center;justify-content:center;
    width:52px;height:52px;border:none;border-radius:50%;background:#a50034;color:#fff;cursor:pointer;
    box-shadow:0 4px 14px rgba(0,0,0,.22);transition:transform .12s}
  .hd-fab:hover{transform:scale(1.06)}
  .hd-fab:active{transform:scale(.96)}
  .hd-panel{position:fixed;right:20px;bottom:84px;z-index:60;display:flex;flex-direction:column;
    width:min(360px,calc(100vw - 40px));height:min(540px,calc(100dvh - 120px));background:#fff;
    border:1px solid #ddd;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);overflow:hidden}
  .hd-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #eee;background:#fff}
  .hd-head strong{font-size:13px;letter-spacing:-.02em}
  .hd-head span{font-size:11px;color:#6b6b6b}
  .hd-close{margin-left:auto;width:28px;height:28px;border:none;background:none;color:#6b6b6b;font-size:13px;
    cursor:pointer;border-radius:6px}
  .hd-close:hover{background:#f5f5f5;color:#1a1a1a}
  .hd-body{flex:1;min-height:0;overflow-y:auto;padding:14px;background:#fafafa;display:flex;flex-direction:column;gap:10px}
  .hd-msg{max-width:85%;padding:9px 12px;border-radius:12px;font-size:11px;line-height:1.6;white-space:pre-wrap;
    overflow-wrap:break-word;word-break:break-word}
  .hd-msg.user{align-self:flex-end;background:#a50034;color:#fff;border-bottom-right-radius:4px}
  .hd-msg.bot{align-self:flex-start;background:#fff;border:1px solid #e5e5e5;color:#1a1a1a;border-bottom-left-radius:4px}
  .hd-msg.wait{display:flex;align-items:center;gap:8px;color:#6b6b6b;font-style:normal}
  .hd-spin{flex:none;width:14px;height:14px;border:2px solid #e0e0e0;border-top-color:#a50034;border-radius:50%;
    animation:hd-spin .8s linear infinite}
  @keyframes hd-spin{to{transform:rotate(360deg)}}
  @media (prefers-reduced-motion:reduce){.hd-spin{animation-duration:1.6s}}
  .hd-sug{display:flex;flex-wrap:wrap;gap:6px}
  .hd-sug button{border:1px solid #ddd;background:#fff;border-radius:999px;padding:6px 11px;font-size:11px;
    color:#444;cursor:pointer;text-align:left}
  .hd-sug button:hover{border-color:#a50034;color:#a50034;background:#fff1f5}
  .hd-foot{display:flex;gap:8px;padding:10px;border-top:1px solid #eee;background:#fff}
  .hd-input{flex:1;min-width:0;height:38px;padding:0 12px;border:1px solid #ccc;border-radius:8px;font-size:11px}
  .hd-input:focus{outline:none;border-color:#a50034}
  .hd-send{height:38px;padding:0 14px;border:none;border-radius:8px;background:#a50034;color:#fff;font-size:11px;
    font-weight:700;cursor:pointer}
  .hd-send:disabled{opacity:.45;cursor:default}
  @media print{.hd-fab,.hd-panel{display:none!important}}
  `;

  // ---------- DOM ----------

  const ICON_CHAT =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M8 10h8"/><path d="M8 14h5"/></svg>';
  const ICON_X =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "hd-fab no-print";
  fab.setAttribute("aria-label", "도움말 챗봇 열기");
  fab.setAttribute("data-helpdesk-fab", "");
  fab.innerHTML = ICON_CHAT;
  document.body.appendChild(fab);

  let panel = null;
  const history = [];          // {role, content} — 이 탭에서만 유지
  let busy = false;

  function greet() {
    return (
      "안녕하세요. 면접 AX 도움말입니다.\n지금 보고 계신 화면은 「" +
      screenOf() +
      "」입니다.\n다섯 화면의 사용법과 자주 겪는 문제를 답해 드립니다. 아래 질문을 누르거나 궁금한 것을 적어 주십시오."
    );
  }

  function open() {
    if (panel) { close(); return; }
    panel = document.createElement("div");
    panel.className = "hd-panel no-print";
    panel.setAttribute("data-helpdesk-panel", "");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "도움말 챗봇");
    panel.innerHTML =
      '<div class="hd-head"><strong>도움말</strong><span>면접 AX</span>' +
      '<button type="button" class="hd-close" aria-label="닫기">' + ICON_X + "</button></div>" +
      '<div class="hd-body" data-helpdesk-body></div>' +
      '<div class="hd-foot"><input class="hd-input" data-helpdesk-input type="text" placeholder="궁금한 것을 물어보세요" />' +
      '<button type="button" class="hd-send" data-helpdesk-send>전송</button></div>';
    document.body.appendChild(panel);

    panel.querySelector(".hd-close").addEventListener("click", close);
    const input = panel.querySelector("[data-helpdesk-input]");
    panel.querySelector("[data-helpdesk-send]").addEventListener("click", () => send(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) send(input.value);
    });

    const body = panel.querySelector("[data-helpdesk-body]");
    if (history.length === 0) {
      bubble("bot", greet());
      const sug = document.createElement("div");
      sug.className = "hd-sug";
      (SUGGESTS[screenOf()] || SUGGESTS["홈"]).forEach((q) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = q;
        b.addEventListener("click", () => { sug.remove(); send(q); });
        sug.appendChild(b);
      });
      body.appendChild(sug);
    } else {
      for (const m of history) bubble(m.role === "user" ? "user" : "bot", m.content);
    }
    input.focus();
  }

  function close() {
    if (panel) { panel.remove(); panel = null; }
  }

  function bubble(kind, text) {
    const body = panel && panel.querySelector("[data-helpdesk-body]");
    if (!body) return null;
    const el = document.createElement("div");
    el.className = "hd-msg " + kind;
    el.textContent = text;
    body.appendChild(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  // ---------- 호출 ----------

  function cfg() {
    const c = (typeof window !== "undefined" && window.APP_CONFIG) || {};
    return {
      url: c.LLM_API_URL || "",
      key: (c.LLM_API_KEY || "").trim(),
      model: c.LLM_MODEL || "",
    };
  }

  async function send(text) {
    text = (text || "").trim();
    if (!text || busy || !panel) return;
    const input = panel.querySelector("[data-helpdesk-input]");
    input.value = "";
    bubble("user", text);
    history.push({ role: "user", content: text });

    const { url, key, model } = cfg();
    if (!key) {
      const msg =
        "도움말 챗봇이 아직 연결되지 않았습니다.\n배포 폴더의 config.js 에 LLM_API_KEY 를 등록하면 이 자리에서 바로 답해 드립니다.\n연결 전에는 상단 「안내」 버튼의 화면 둘러보기에서 사용법을 순서대로 보실 수 있습니다.";
      bubble("bot", msg);
      history.push({ role: "assistant", content: msg });
      return;
    }

    busy = true;
    const sendBtn = panel.querySelector("[data-helpdesk-send]");
    if (sendBtn) sendBtn.disabled = true;
    /* 답이 올 때까지 원형 스피너 + 문구. 답이 오면 textContent 대입이 스피너까지 걷어낸다 */
    const wait = bubble("bot wait", "생각하는 중…");
    if (wait) {
      const spin = document.createElement("span");
      spin.className = "hd-spin";
      spin.setAttribute("aria-hidden", "true");
      wait.prepend(spin);
    }

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: KNOWLEDGE + "\n\n[사용자가 지금 보고 있는 화면: " + screenOf() + "]" },
            ...history.slice(-8),
          ],
          stream: false,
          max_tokens: 700,
        }),
      });
      if (!res.ok) throw new Error("응답 오류 " + res.status);
      const data = await res.json();
      const answer = ((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "").trim();
      if (!answer) throw new Error("빈 응답");
      if (wait) { wait.classList.remove("wait"); wait.textContent = answer; }
      history.push({ role: "assistant", content: answer });
    } catch {
      const msg = "지금은 답변을 가져오지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주십시오.";
      if (wait) { wait.classList.remove("wait"); wait.textContent = msg; }
      history.push({ role: "assistant", content: msg });
    } finally {
      busy = false;
      if (sendBtn) sendBtn.disabled = false;
      const body = panel && panel.querySelector("[data-helpdesk-body]");
      if (body) body.scrollTop = body.scrollHeight;
    }
  }

  fab.addEventListener("click", open);
})();
