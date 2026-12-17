/* ==========================================================================
   CAPA DE SINCRONIZACIÓN EN TIEMPO REAL Y COLA OFFLINE (INDEXEDDB + SSE)
   - Con servidor local/web: SSE (/api/events) + POST (/api/action)
   - Cola offline persistente en IndexedDB (con fallback a localStorage)
   - Estado efectivo optimista mientras haya capturas pendientes de subir
   - Fallback automático con BroadcastChannel + localStorage en file://
   ========================================================================== */

(function (global) {
  const ENGINE = global.FLASH_FAMA_ENGINE;
  const STORAGE_STATE_KEY = "flash_fama_session_state_v1";
  const STORAGE_QUEUE_KEY = "flash_fama_offline_queue_v1";
  const CHANNEL_NAME = "flash_fama_realtime_channel";
  const IDB_NAME = "flash_fama_offline_db";
  const IDB_STORE = "queue";

  function openQueueDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in global)) {
        reject(new Error("IndexedDB ez dago erabilgarri"));
        return;
      }
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "qid", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB errorea"));
    });
  }

  function createSyncClient({ onState, onStatus }) {
    const isHttpOrigin =
      global.location.protocol === "http:" || global.location.protocol === "https:";

    let mode = isHttpOrigin ? "server" : "local";
    let baseState = ENGINE.createInitialState();
    let queueCache = [];
    let eventSource = null;
    let flushing = false;
    let reconnectTimer = null;
    let pollTimer = null;
    let pollingActive = false;
    let sseOpenedOnce = false;
    let flushRetryTimer = null;
    let localTickTimer = null;
    let channel = null;

    /* --------------------------------------------------------------
       PERSISTENCIA DE COLA OFFLINE (INDEXEDDB + FALLBACK LOCALSTORAGE)
       -------------------------------------------------------------- */
    async function loadQueueFromStorage() {
      try {
        const db = await openQueueDb();
        const items = await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, "readonly");
          const store = tx.objectStore(IDB_STORE);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        db.close();
        queueCache = items;
        return queueCache;
      } catch {
        try {
          const raw = global.localStorage.getItem(STORAGE_QUEUE_KEY);
          queueCache = raw ? JSON.parse(raw) : [];
        } catch {
          queueCache = [];
        }
        return queueCache;
      }
    }

    async function enqueuePersistent(action) {
      const entry = {
        action,
        enqueuedAt: Date.now(),
      };
      try {
        const db = await openQueueDb();
        const key = await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, "readwrite");
          const store = tx.objectStore(IDB_STORE);
          const req = store.add(entry);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        db.close();
        entry.qid = key;
        queueCache.push(entry);
      } catch {
        entry.qid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        queueCache.push(entry);
        try {
          global.localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(queueCache));
        } catch {}
      }
      return entry;
    }

    async function shiftPersistent(qid) {
      queueCache = queueCache.filter((item) => item.qid !== qid);
      try {
        const db = await openQueueDb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, "readwrite");
          const store = tx.objectStore(IDB_STORE);
          const req = store.delete(qid);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        db.close();
      } catch {
        try {
          global.localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(queueCache));
        } catch {}
      }
    }

    function computeEffectiveState() {
      let effective = JSON.parse(JSON.stringify(baseState));
      const now = Date.now();
      if (mode === "server" && queueCache.length > 0) {
        for (const item of queueCache) {
          const act = item.action;
          effective = ENGINE.applyAction(
            effective,
            act,
            act.clientShotAt || item.enqueuedAt || now
          );
        }
      }
      ENGINE.tickState(effective, now);
      return effective;
    }

    function emitStatus(text, tone) {
      if (onStatus) {
        onStatus({
          text,
          tone,
          queueLength: queueCache.length,
          mode,
        });
      }
    }

    function notifyState() {
      if (onState) onState(computeEffectiveState());
    }

    function commitBaseState(nextState) {
      if (!nextState) return;
      baseState = nextState;
      try {
        global.localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(nextState));
      } catch {}
      notifyState();
    }

    /* --------------------------------------------------------------
       MODO SERVIDOR REAL (HTTP + SSE + COLA OFFLINE)
       -------------------------------------------------------------- */
    async function postActionToServer(action) {
      const resp = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = await resp.json();
      if (data && data.state) {
        baseState = data.state;
        try {
          global.localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(data.state));
        } catch {}
      }
      return data;
    }

    async function flushOfflineQueue() {
      if (flushing || mode !== "server") return;
      if (queueCache.length === 0) return;

      flushing = true;
      try {
        while (queueCache.length > 0) {
          const head = queueCache[0];
          await postActionToServer(head.action);
          await shiftPersistent(head.qid);
        }
        emitStatus("Konektatuta", "online");
        notifyState();
      } catch {
        emitStatus(`Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`, "warning");
        notifyState();
      } finally {
        flushing = false;
      }
    }

    async function fetchInitialServerState() {
      const resp = await fetch("/api/state", { cache: "no-store" });
      if (!resp.ok) throw new Error("Zerbitzariak ez du erantzun");
      const contentType = resp.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("API JSON ez dago erabilgarri");
      }
      const state = await resp.json();
      if (!state || !state.session || !state.paparazzis) {
        throw new Error("Egoera baliogabea");
      }
      commitBaseState(state);
      return state;
    }

    function startPollingMode() {
      if (pollingActive) return;
      pollingActive = true;
      emitStatus(
        queueCache.length > 0 ? `Bidaltzen... (${queueCache.length})` : "Konektatuta",
        queueCache.length > 0 ? "warning" : "online"
      );

      pollTimer = setInterval(async () => {
        if (navigator.onLine === false) {
          emitStatus(
            queueCache.length > 0
              ? `Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`
              : "Konexiorik gabe — sarearen zain",
            "offline"
          );
          return;
        }
        try {
          const next = await fetchInitialServerState();
          if (next) {
            emitStatus(
              queueCache.length > 0 ? `Bidaltzen... (${queueCache.length})` : "Konektatuta",
              queueCache.length > 0 ? "warning" : "online"
            );
          }
        } catch {
          emitStatus(
            queueCache.length > 0
              ? `Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`
              : "Zerbitzarira berriz konektatzen...",
            "offline"
          );
        }
      }, 1000);
    }

    function connectSse() {
      if (pollingActive) return;
      if (eventSource) {
        try {
          eventSource.close();
        } catch {}
      }

      eventSource = new EventSource("/api/events");

      eventSource.addEventListener("open", () => {
        sseOpenedOnce = true;
        if (queueCache.length > 0) {
          emitStatus(`Bidaltzen... (${queueCache.length})`, "warning");
          flushOfflineQueue();
        } else {
          emitStatus("Konektatuta", "online");
        }
      });

      eventSource.addEventListener("state", (evt) => {
        sseOpenedOnce = true;
        try {
          const next = JSON.parse(evt.data);
          commitBaseState(next);
          if (queueCache.length > 0) {
            emitStatus(`Bidaltzen... (${queueCache.length})`, "warning");
          } else {
            emitStatus("Konektatuta", "online");
          }
        } catch {}
      });

      eventSource.onerror = async () => {
        if (eventSource) {
          try {
            eventSource.close();
          } catch {}
          eventSource = null;
        }

        // SSE ez badago (adib. Netlify zerbitzarigabeko hodeian), pasatu 1s-ko polling azkarrera
        if (!sseOpenedOnce) {
          try {
            await fetchInitialServerState();
            startPollingMode();
            return;
          } catch {}
        }

        emitStatus(
          queueCache.length > 0
            ? `Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`
            : "Zerbitzarira berriz konektatzen...",
          "offline"
        );
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectSse, 2000);
      };
    }

    /* --------------------------------------------------------------
       MODO FALLBACK LOCAL ENTRE PESTAÑAS (SIN SERVIDOR / FILE://)
       -------------------------------------------------------------- */
    function loadCachedStateOrDefault() {
      try {
        const raw = global.localStorage.getItem(STORAGE_STATE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.session && parsed.paparazzis) return parsed;
        }
      } catch {}
      return ENGINE.createInitialState();
    }

    function initLocalFallback() {
      mode = "local";
      commitBaseState(loadCachedStateOrDefault());
      emitStatus("Modu lokala (zerbitzaririk gabe)", "local");

      if ("BroadcastChannel" in global) {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (evt) => {
          if (evt.data && evt.data.type === "STATE_SYNC" && evt.data.state) {
            commitBaseState(evt.data.state);
          }
        };
      }

      global.addEventListener("storage", (evt) => {
        if (evt.key === STORAGE_STATE_KEY && evt.newValue) {
          try {
            commitBaseState(JSON.parse(evt.newValue));
          } catch {}
        }
      });

      localTickTimer = setInterval(() => {
        const copy = JSON.parse(JSON.stringify(baseState));
        if (ENGINE.tickState(copy, Date.now())) {
          commitBaseState(copy);
          if (channel) channel.postMessage({ type: "STATE_SYNC", state: copy });
        } else {
          notifyState();
        }
      }, 400);
    }

    async function start() {
      await loadQueueFromStorage();

      if (isHttpOrigin) {
        try {
          // Mostrar primero último estado cacheado para arranque instantáneo offline
          commitBaseState(loadCachedStateOrDefault());
          await fetchInitialServerState();
          connectSse();
          await flushOfflineQueue();
        } catch {
          // Si el servidor está momentáneamente caído pero ya tenemos shell PWA, reintentar SSE/cola
          emitStatus(
            queueCache.length > 0
              ? `Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`
              : "Konexiorik gabe — sarearen zain",
            "offline"
          );
          connectSse();
        }

        localTickTimer = setInterval(() => {
          notifyState();
        }, 250);

        flushRetryTimer = setInterval(() => {
          if (queueCache.length > 0 && navigator.onLine !== false) {
            flushOfflineQueue();
          }
        }, 3500);

        global.addEventListener("online", () => {
          flushOfflineQueue();
          fetchInitialServerState().catch(() => {});
        });
        return;
      }

      initLocalFallback();
    }

    async function dispatch(action) {
      // Sellar timestamp exacto en el momento de la captura
      if (action && action.type === "SUBMIT_PHOTO") {
        const now = Date.now();
        action = Object.assign({}, action, {
          photoId:
            action.photoId || `foto-${now}-${Math.random().toString(36).slice(2, 7)}`,
          clientShotAt: action.clientShotAt || now,
          timestamp: action.timestamp || new Date(now).toISOString(),
          timeDisplay:
            action.timeDisplay ||
            new Date(now).toLocaleTimeString("eu", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
        });
      }

      if (mode === "local") {
        const next = ENGINE.applyAction(baseState, action, action.clientShotAt || Date.now());
        commitBaseState(next);
        if (channel) channel.postMessage({ type: "STATE_SYNC", state: next });
        return { ok: true, state: next };
      }

      // Si ya había cola pendiente o falla la red, encolar y aplicar estado optimista
      if (queueCache.length > 0 || navigator.onLine === false) {
        await enqueuePersistent(action);
        emitStatus(`Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`, "warning");
        notifyState();
        flushOfflineQueue();
        return { ok: false, queued: true };
      }

      try {
        const res = await postActionToServer(action);
        notifyState();
        return res;
      } catch {
        await enqueuePersistent(action);
        emitStatus(`Konexiorik gabe — argazkiak ilaran gordetzen... (${queueCache.length})`, "offline");
        notifyState();
        return { ok: false, queued: true };
      }
    }

    function getState() {
      return computeEffectiveState();
    }

    return {
      start,
      dispatch,
      getState,
    };
  }

  global.FLASH_FAMA_SYNC = {
    createSyncClient,
  };
})(window);
