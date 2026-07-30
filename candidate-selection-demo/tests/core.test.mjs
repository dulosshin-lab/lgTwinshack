import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const corePath = join(here, "..", "core.js");
const Core = existsSync(corePath) ? createRequire(import.meta.url)(corePath) : {};

const candidates = [
  {
    id: "C-001",
    name: "지원자 001",
    educationLevel: "석사",
    major: "컴퓨터공학",
    appliedRole: "AI·데이터",
    school: "가람대학교",
    awards: ["교내 프로젝트 우수상"],
  },
  {
    id: "C-002",
    name: "지원자 002",
    educationLevel: "학사",
    major: "산업공학",
    appliedRole: "생산기술",
    school: "누리대학교",
    awards: [],
  },
];

test("복합 필터로 희망 지원자만 찾는다", () => {
  assert.equal(typeof Core.filterCandidates, "function");

  // Given
  const requests = [
    {
      candidateId: "C-001",
      teamId: "ai",
      teamName: "AI솔루션팀",
      interviewers: ["김면접"],
      updatedAt: "2026-07-30T09:00:00.000Z",
    },
  ];

  // When
  const result = Core.filterCandidates(candidates, requests, {
    query: "컴퓨터",
    education: "석사",
    role: "AI·데이터",
    major: "공학",
    awardStatus: "awarded",
    status: "requested",
    teamId: "ai",
  });

  // Then
  assert.deepEqual(result.map(({ id }) => id), ["C-001"]);
});

test("한글 학력 검색어로 지원자를 찾는다", () => {
  assert.equal(typeof Core.filterCandidates, "function");
  assert.deepEqual(
    Core.filterCandidates(candidates, [], { query: "학사" }).map(({ id }) => id),
    ["C-002"],
  );
});

test("같은 팀 재신청은 갱신하고 다른 팀 신청은 보존한다", () => {
  assert.equal(typeof Core.upsertRequest, "function");

  // Given
  const before = [
    {
      candidateId: "C-001",
      teamId: "ai",
      teamName: "AI솔루션팀",
      interviewers: ["김면접"],
      updatedAt: "2026-07-30T09:00:00.000Z",
    },
    {
      candidateId: "C-001",
      teamId: "robot",
      teamName: "로봇응용기술팀",
      interviewers: ["이면접"],
      updatedAt: "2026-07-30T09:10:00.000Z",
    },
  ];

  // When
  const result = Core.upsertRequest(before, {
    candidateId: "C-001",
    teamId: "ai",
    teamName: "AI솔루션팀",
    interviewers: ["박면접", "박면접", " 최면접 "],
    updatedAt: "2026-07-30T10:00:00.000Z",
  });

  // Then
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.find(({ teamId }) => teamId === "ai").interviewers,
    ["박면접", "최면접"],
  );
  assert.equal(result.some(({ teamId }) => teamId === "robot"), true);
});

test("취소는 대상 팀의 신청만 제거한다", () => {
  assert.equal(typeof Core.removeRequest, "function");

  // Given
  const before = [
    { candidateId: "C-001", teamId: "ai" },
    { candidateId: "C-001", teamId: "robot" },
  ];

  // When
  const result = Core.removeRequest(before, "C-001", "ai");

  // Then
  assert.deepEqual(result, [{ candidateId: "C-001", teamId: "robot" }]);
});

test("복수 팀 신청을 지원자 한 건으로 모아 일정 편성 JSON을 만든다", () => {
  assert.equal(typeof Core.buildSchedulerExport, "function");

  // Given
  const requests = [
    {
      candidateId: "C-001",
      teamId: "robot",
      teamName: "로봇응용기술팀",
      interviewers: ["이면접"],
      updatedAt: "2026-07-30T09:10:00.000Z",
    },
    {
      candidateId: "C-001",
      teamId: "ai",
      teamName: "AI솔루션팀",
      interviewers: ["김면접"],
      updatedAt: "2026-07-30T09:00:00.000Z",
    },
  ];

  // When
  const result = Core.buildSchedulerExport(
    candidates,
    requests,
    "2026-07-30T10:00:00.000Z",
  );

  // Then
  assert.equal(result.schemaVersion, "1.0");
  assert.deepEqual(result.meta, {
    candidateCount: 1,
    requestCount: 2,
    teamCount: 2,
  });
  assert.deepEqual(result.apps[0].teams, ["AI솔루션팀", "로봇응용기술팀"]);
  assert.deepEqual(result.apps[0].interviewers, ["김면접", "이면접"]);
  assert.deepEqual(result.apps[0].iv, [
    { t: "AI솔루션팀", n: "김면접" },
    { t: "로봇응용기술팀", n: "이면접" },
  ]);
});
