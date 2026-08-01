/* 신청 포털 화면 안내 — 편성 앱의 Tour 와 같은 일을 하는 정적 페이지판.

   이 포털은 빌드 없는 순수 HTML/JS 라 React 컴포넌트를 쓸 수 없다. 그래서 같은 규칙을
   그대로 옮겨 적었다: 진입 안내 한 번 → 「둘러보기」를 누르면 실제 UI 를 순서대로 가리킨다.
   저장 키(tour.seen.*)도 편성 앱과 같은 이름을 쓴다.

   ⚠️ 문구는 지금 실제로 되는 것만 말한다. 대상을 못 찾으면 그 단계는 건너뛴다. */
(function () {
  "use strict";

  var KEY = "tour.seen.portal";
  var PAD = 12;
  var BUBBLE_W = 340;

  var PAGE = {
    title: "면접 신청 포털 — 여기서 시작합니다",
    lead:
      "팀이 직접 지원자를 찾아 면접관을 지정합니다. 엑셀을 주고받을 일이 없어져 " +
      "현행 5단계 중 ①~④ 가 통째로 사라지는 자리입니다.",
    points: [
      "왼쪽 — 학력·직무·전공·수상으로 좁히는 필터",
      "가운데 — 지원자를 눌러 면접관을 지정하고 신청",
      "오른쪽 위 — HR 화면에서 팀별 신청 현황과 중복 확인",
    ],
    steps: [
      {
        target: ".role-tabs",
        place: "left",
        title: "두 가지 화면",
        body:
          "「팀 화면」은 각 팀이 지원자를 골라 신청하는 곳, 「HR 화면」은 간사가 팀별 신청 현황과 " +
          "복수 팀 중복 신청을 확인하는 곳입니다.",
      },
      {
        target: "#team-select",
        place: "bottom",
        title: "어느 팀으로 신청하는가",
        body:
          "데모라서 팀을 직접 고릅니다. 실제로는 로그인한 담당자의 팀이 열립니다. " +
          "신청은 선택한 팀 몫으로만 저장됩니다.",
      },
      {
        target: "[data-roster-upload]",
        place: "bottom",
        title: "명단 엑셀 업로드",
        body:
          "취합파일.xlsx 를 그대로 넣으면 실제 지원자 명단으로 바뀝니다 — 브라우저 안에서만 읽고 " +
          "서버로는 아무것도 보내지 않습니다. 학점·어학 열이 생기고 상세에 전 컬럼이 정리됩니다. " +
          "「샘플 명단으로」를 누르면 언제든 되돌아옵니다.",
      },
      {
        target: ".filter-rail",
        place: "right",
        title: "지원자 좁히기",
        body:
          "익명 지원자 명부를 학력·지망 직무·전공·수상 여부로 좁히고, 검색으로 이름·전공·학교·수상을 " +
          "한 번에 찾습니다. 이미 신청한 사람만 따로 볼 수도 있습니다.",
      },
      {
        target: ".data-table",
        place: "top",
        title: "누르면 신청",
        body:
          "지원자를 누르면 상세가 열리고 거기서 면접관을 적어 신청합니다. 여러 명이면 쉼표로 구분합니다. " +
          "면접관이 없는 신청은 편성 대상이 되지 않습니다.",
      },
      {
        target: ".step-rail",
        place: "bottom",
        title: "여기는 ① 단계입니다",
        body:
          "상단 ①~⑤ 는 편성 앱과 같은 업무 순서이고, 이 화면이 그 첫 단계입니다. " +
          "「② 편성」 을 누르면 바로 다음 단계로 갑니다 — 같은 브라우저면 편성 화면이 이 신청을 " +
          "그대로 읽습니다. 팀별 PC 가 다르면 HR 화면에서 .json 으로 내려받아 끌어다 놓으면 병합됩니다.",
      },
    ],
  };

  function seen() {
    try { return localStorage.getItem(KEY) === "1"; } catch (e) { return true; }
  }
  function markSeen() {
    try { localStorage.setItem(KEY, "1"); } catch (e) { /* 사생활 보호 모드 */ }
  }
  function forget() {
    try { localStorage.removeItem(KEY); } catch (e) { /* 위와 같다 */ }
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }

  function clear() {
    var old = document.querySelector(".tour-layer");
    if (old) old.remove();
    document.removeEventListener("keydown", onKey, true);
  }

  var ctl = { i: 0, mode: "idle" };

  function onKey(e) {
    if (ctl.mode === "idle") return;
    if (e.key === "Escape") { close(); }
    else if (ctl.mode === "steps" && (e.key === "ArrowRight" || e.key === "Enter")) { step(ctl.i + 1); }
    else if (ctl.mode === "steps" && e.key === "ArrowLeft") { step(ctl.i - 1); }
  }

  function close() {
    markSeen();
    ctl.mode = "idle";
    clear();
  }

  function intro() {
    clear();
    ctl.mode = "intro";
    document.addEventListener("keydown", onKey, true);

    var layer = el("div", "tour-layer");
    var back = el("div", "tour-backdrop");
    back.addEventListener("click", close);

    var card = el("div", "tour-card tour-intro");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.innerHTML =
      '<div class="tour-card-head"><div class="tour-eyebrow">화면 안내</div>' +
      "<h2>" + PAGE.title + "</h2></div>" +
      '<div class="tour-card-body"><p>' + PAGE.lead + "</p><ul>" +
      PAGE.points.map(function (p) { return "<li><span>✓</span>" + p + "</li>"; }).join("") +
      "</ul></div>" +
      '<div class="tour-card-foot"><span class="tour-note">' + PAGE.steps.length +
      "단계 · 언제든 상단 「안내」로 다시 볼 수 있습니다</span>" +
      '<span class="tour-actions">' +
      '<button class="button button-secondary button-small" data-tour-skip>닫기</button>' +
      '<button class="button button-primary button-small" data-tour-start>둘러보기 →</button>' +
      "</span></div>";

    card.querySelector("[data-tour-skip]").addEventListener("click", close);
    card.querySelector("[data-tour-start]").addEventListener("click", function () {
      markSeen();
      step(0);
    });

    layer.appendChild(back);
    layer.appendChild(card);
    document.body.appendChild(layer);
    card.focus();
  }

  function place(want, b) {
    var vw = window.innerWidth, vh = window.innerHeight;
    if (want === "right" && b.left + b.width + BUBBLE_W + PAD * 2 > vw) return "left";
    if (want === "left" && b.left - BUBBLE_W - PAD * 2 < 0) return "right";
    if (want === "bottom" && b.top + b.height + 220 > vh) return "top";
    if (want === "top" && b.top - 220 < 0) return "bottom";
    return want;
  }

  function step(i) {
    var steps = PAGE.steps;
    if (i < 0) i = 0;
    if (i >= steps.length) { close(); return; }

    var s = steps[i];
    var node = document.querySelector(s.target);
    if (!node) { step(i + 1); return; }          // 없는 것을 가리키며 멈추지 않는다

    ctl.i = i;
    ctl.mode = "steps";
    clear();
    document.addEventListener("keydown", onKey, true);
    node.scrollIntoView({ block: "center", behavior: "smooth" });

    var layer = el("div", "tour-layer");
    var back = el("div", "tour-catch");
    back.addEventListener("click", close);
    var ring = el("div", "tour-ring");
    var bubble = el("div", "tour-card tour-bubble");
    bubble.setAttribute("role", "dialog");
    bubble.setAttribute("aria-modal", "true");
    bubble.innerHTML =
      '<span class="tour-arrow" aria-hidden="true"></span>' +
      '<div class="tour-bubble-head"><span class="tour-badge">' + (i + 1) + "</span>" +
      "<h2>" + s.title + "</h2>" +
      '<button class="tour-x" aria-label="안내 닫기">×</button></div>' +
      "<p>" + s.body + "</p>" +
      '<div class="tour-card-foot"><span class="tour-note">' + (i + 1) + " / " + steps.length + "</span>" +
      '<span class="tour-actions">' +
      '<button class="button button-secondary button-small" data-tour-prev' + (i === 0 ? " disabled" : "") + ">이전</button>" +
      '<button class="button button-primary button-small" data-tour-next>' + (i === steps.length - 1 ? "마침" : "다음") + "</button>" +
      "</span></div>";

    bubble.querySelector(".tour-x").addEventListener("click", close);
    bubble.querySelector("[data-tour-prev]").addEventListener("click", function () { step(i - 1); });
    bubble.querySelector("[data-tour-next]").addEventListener("click", function () { step(i + 1); });

    layer.appendChild(back);
    layer.appendChild(ring);
    layer.appendChild(bubble);
    document.body.appendChild(layer);

    function measure() {
      var r = node.getBoundingClientRect();
      ring.style.top = r.top - 4 + "px";
      ring.style.left = r.left - 4 + "px";
      ring.style.width = r.width + 8 + "px";
      ring.style.height = r.height + 8 + "px";

      var p = place(s.place || "bottom", r);
      var vw = window.innerWidth, vh = window.innerHeight;
      bubble.style.top = bubble.style.left = bubble.style.right = bubble.style.bottom = "auto";
      bubble.style.width = BUBBLE_W + "px";
      bubble.dataset.place = p;
      if (p === "top") {
        bubble.style.bottom = vh - r.top + PAD + "px";
        bubble.style.left = Math.max(PAD, Math.min(r.left + r.width / 2 - BUBBLE_W / 2, vw - BUBBLE_W - PAD)) + "px";
      } else if (p === "left") {
        bubble.style.right = vw - r.left + PAD + "px";
        bubble.style.top = Math.max(PAD, Math.min(r.top, vh - 260)) + "px";
      } else if (p === "right") {
        bubble.style.left = r.left + r.width + PAD + "px";
        bubble.style.top = Math.max(PAD, Math.min(r.top, vh - 260)) + "px";
      } else {
        bubble.style.top = r.top + r.height + PAD + "px";
        bubble.style.left = Math.max(PAD, Math.min(r.left + r.width / 2 - BUBBLE_W / 2, vw - BUBBLE_W - PAD)) + "px";
      }
    }
    measure();
    setTimeout(measure, 240);
    setTimeout(measure, 540);
    layer._measure = measure;
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    bubble.focus();
  }

  /* 화면이 실제로 그려진 뒤에 띄운다 — 로딩 문구를 가리키며 설명하면 안내가 아니다 */
  function whenReady(fn) {
    var tries = 0;
    var timer = setInterval(function () {
      if (document.querySelector("#app .page") || ++tries > 60) {
        clearInterval(timer);
        fn();
      }
    }, 200);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.querySelector("[data-tour-open]");
    if (btn) btn.addEventListener("click", function () { forget(); intro(); });
    if (seen()) return;
    whenReady(function () { if (!seen()) intro(); });
  });
})();
