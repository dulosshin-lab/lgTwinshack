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

  return {
    filterCandidates,
    upsertRequest,
    removeRequest,
    buildSchedulerExport,
  };
});
