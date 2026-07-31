(function (root) {
  "use strict";

  /* 편성 대시보드와 **같은 데이터베이스**를 쓴다 — 그래서 여기서 신청하면
     대시보드가 파일을 주고받지 않고 바로 읽는다.
     저장소 목록은 app/src/io/idb.ts 의 STORES 와 맞춰 둔다. 어느 쪽이 먼저 열려도
     같은 스키마가 만들어져야 한다 (한쪽만 만들면 다른 쪽이 없는 저장소를 찾게 된다). */
  const databaseName = "interview-scheduler";
  const databaseVersion = 1;
  const storeName = "requests";
  const stores = {
    files: { keyPath: "name" },
    memo: { keyPath: "key" },
    questions: { keyPath: "applicant_id" },
    move_log: { keyPath: "id", autoIncrement: true },
    version: { keyPath: "id", autoIncrement: true },
    requests: { keyPath: "key" },
    submissions: { keyPath: "name" },
  };

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, databaseVersion);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [name, options] of Object.entries(stores))
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options);
      };
      request.onsuccess = () => resolve(request.result);
    });
  }

  async function useStore(mode, operation) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => database.close();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async function listRequests() {
    const records = await useStore("readonly", (store) => store.getAll());
    return records.map(({ key, ...request }) => request);
  }

  function putRequest(request) {
    return useStore("readwrite", (store) =>
      store.put({
        ...request,
        key: `${request.candidateId}::${request.teamId}`,
      }),
    );
  }

  function deleteRequest(candidateId, teamId) {
    return useStore("readwrite", (store) =>
      store.delete(`${candidateId}::${teamId}`),
    );
  }

  root.PortalStorage = {
    listRequests,
    putRequest,
    deleteRequest,
  };
})(globalThis);
