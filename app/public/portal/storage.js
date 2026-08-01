(function (root) {
  "use strict";

  /* 편성 대시보드와 **같은 데이터베이스**를 쓴다 — 그래서 여기서 신청하면
     대시보드가 파일을 주고받지 않고 바로 읽는다.
     저장소 목록은 app/src/io/idb.ts 의 STORES 와 맞춰 둔다. 어느 쪽이 먼저 열려도
     같은 스키마가 만들어져야 한다 (한쪽만 만들면 다른 쪽이 없는 저장소를 찾게 된다). */
  const databaseName = "interview-scheduler";
  /* ⚠️ app/src/io/idb.ts 의 DB_VERSION 과 **반드시 같아야 한다.**
     여기가 낮으면 편성 앱이 먼저 열린 브라우저에서 이 포털이 VersionError 로 통째로 죽는다
     (실제로 그랬다 — 앱을 v2 로 올리고 여기를 1로 두었더니 "데모를 시작하지 못했습니다").
     3 — 엑셀로 올린 지원자 명부(candidates) 저장소를 더했다. */
  const databaseVersion = 3;
  const stores = {
    files: { keyPath: "name" },
    memo: { keyPath: "key" },
    questions: { keyPath: "applicant_id" },
    move_log: { keyPath: "id", autoIncrement: true },
    version: { keyPath: "id", autoIncrement: true },
    requests: { keyPath: "key" },
    submissions: { keyPath: "name" },
    change: { keyPath: "key" },
    candidates: { keyPath: "id" },
  };

  function openAt(version) {
    return new Promise((resolve, reject) => {
      const request = version === undefined
        ? indexedDB.open(databaseName)          // 이미 있는 버전 그대로 연다
        : indexedDB.open(databaseName, version);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [name, options] of Object.entries(stores))
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options);
      };
      request.onsuccess = () => {
        /* 다른 탭(편성 앱)이 더 높은 버전으로 열려고 하면 이 연결이 업그레이드를 막는다 — 비켜 준다 */
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    });
  }

  /* 버전이 어긋나도 포털이 죽지는 않게 한다 — 앱이 우리보다 앞서 있으면 저장소는 이미 다 있다.
     숫자를 맞추는 것이 원칙이고, 이건 그 원칙이 깨졌을 때의 그물이다. */
  async function openDatabase() {
    try {
      return await openAt(databaseVersion);
    } catch (error) {
      if (error && error.name === "VersionError") return openAt(undefined);
      throw error;
    }
  }

  async function useStore(name, mode, operation) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const store = transaction.objectStore(name);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => database.close();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async function listRequests() {
    const records = await useStore("requests", "readonly", (store) => store.getAll());
    return records.map(({ key, ...request }) => request);
  }

  function putRequest(request) {
    return useStore("requests", "readwrite", (store) =>
      store.put({
        ...request,
        key: `${request.candidateId}::${request.teamId}`,
      }),
    );
  }

  function deleteRequest(candidateId, teamId) {
    return useStore("requests", "readwrite", (store) =>
      store.delete(`${candidateId}::${teamId}`),
    );
  }

  // ---------- 지원자 명부 (엑셀 업로드분) ----------
  /* 편성 앱도 같은 저장소를 읽는다(app/src/io/submissions.ts loadCandidates) —
     여기에 명부를 올리면 ② 편성의 신청 경로가 파일 없이 그대로 이어받는다. */

  function listCandidates() {
    return useStore("candidates", "readonly", (store) => store.getAll());
  }

  /** 명부를 통째로 바꾼다 — 한 트랜잭션으로 비우고 다시 채운다 */
  async function replaceCandidates(candidates) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("candidates", "readwrite");
      const store = transaction.objectStore("candidates");
      store.clear();
      for (const candidate of candidates) store.put(candidate);
      transaction.oncomplete = () => { database.close(); resolve(candidates.length); };
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("저장이 중단되었습니다"));
    });
  }

  function clearCandidates() {
    return useStore("candidates", "readwrite", (store) => store.clear());
  }

  root.PortalStorage = {
    listRequests,
    putRequest,
    deleteRequest,
    listCandidates,
    replaceCandidates,
    clearCandidates,
  };
})(globalThis);
