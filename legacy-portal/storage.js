(function (root) {
  "use strict";

  const databaseName = "candidate-selection-demo";
  const storeName = "requests";

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(storeName, { keyPath: "key" });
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
