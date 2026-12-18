/* ==========================================================================
   APLICACIÓN PRINCIPAL SINCRONIZADA (PASO 2)
   Conecta Móvil del Paparazzi (cámara real), Panel de Realización y
   Pantalla Gigante de la Sala sobre sync.js y state.js.
   ========================================================================== */

(function initFlashFamaApp() {
  const SYNC = window.FLASH_FAMA_SYNC;
  if (!SYNC) return;

  const ROLE_STORAGE_KEY = "flash_fama_papa_role_v1";
  const VIEW_STORAGE_KEY = "flash_fama_active_view_v1";
  const LOCKED_ROLE_KEY = "flash_fama_locked_role_v1";

  const LOCKED_ROLES = {
    p1: { view: "paparazzi", papaId: "paparazzi_yatra", celebId: null },
    p2: { view: "paparazzi", papaId: "paparazzi_rosalia", celebId: null },
    c1: { view: "celebrity", papaId: null, celebId: "yatra" },
    c2: { view: "celebrity", papaId: null, celebId: "rosalia" },
    screen: { view: "pantalla", papaId: null, celebId: null },
  };

  function resolveInitialLaunch() {
    let urlRole = null;
    let urlView = null;
    try {
      const params = new URLSearchParams(window.location.search);
      urlRole = params.get("role");
      urlView = params.get("view");
    } catch {}

    if (urlRole && LOCKED_ROLES[urlRole]) {
      sessionStorage.setItem(LOCKED_ROLE_KEY, urlRole);
      return {
        lockedRole: urlRole,
        view: LOCKED_ROLES[urlRole].view,
        papaId: LOCKED_ROLES[urlRole].papaId,
        celebId: LOCKED_ROLES[urlRole].celebId,
      };
    }

    const savedLocked = sessionStorage.getItem(LOCKED_ROLE_KEY);
    if (savedLocked && LOCKED_ROLES[savedLocked] && !urlView) {
      return {
        lockedRole: savedLocked,
        view: LOCKED_ROLES[savedLocked].view,
        papaId: LOCKED_ROLES[savedLocked].papaId,
        celebId: LOCKED_ROLES[savedLocked].celebId,
      };
    }

    const fallbackView =
      urlView && ["landing", "paparazzi", "celebrity", "realizacion", "pantalla"].includes(urlView)
        ? urlView
        : sessionStorage.getItem(VIEW_STORAGE_KEY) || "landing";

    return {
      lockedRole: null,
      view: fallbackView,
      papaId: localStorage.getItem(ROLE_STORAGE_KEY) || "paparazzi_yatra",
      celebId: "yatra",
    };
  }

  const initialLaunch = resolveInitialLaunch();
  const lockedRole = initialLaunch.lockedRole;
  let currentView = initialLaunch.view;
  let assignedPapaId = initialLaunch.papaId || "paparazzi_yatra";
  let assignedCelebId = initialLaunch.celebId || "yatra";
  let cameraStream = null;
  let cameraReady = false;
  let isShooting = false;
  let wakeLockSentinel = null;
  let deferredInstallPrompt = null;

  if (lockedRole) {
    document.body.classList.add("is-role-locked");
    document.body.dataset.lockedRole = lockedRole;
    if (LOCKED_ROLES[lockedRole].papaId) {
      localStorage.setItem(ROLE_STORAGE_KEY, LOCKED_ROLES[lockedRole].papaId);
    }
  }

  const isStandalonePwa =
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;

  if (isStandalonePwa) {
    document.body.classList.add("is-standalone");
  }

  const previewNav = document.getElementById("preview-nav");
  const syncBadge = document.getElementById("sync-status-badge");
  const landingSyncChip = document.getElementById("landing-sync-chip");
  const navPills = document.querySelectorAll(".preview-nav__pill");
  const views = {
    landing: document.getElementById("view-landing"),
    paparazzi: document.getElementById("view-paparazzi"),
    celebrity: document.getElementById("view-celebrity"),
    realizacion: document.getElementById("view-realizacion"),
    pantalla: document.getElementById("view-pantalla"),
  };

  /* ------------------------------------------------------------------
     UTILIDADES DE FORMATO
     ------------------------------------------------------------------ */
  function formatClock(totalSeconds) {
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function getLiveTimerSeconds(state) {
    const sess = state.session;
    if (!sess.timerRunning || !sess.lastTickAt) {
      return sess.timerSeconds;
    }
    const elapsed = Math.floor((Date.now() - sess.lastTickAt) / 1000);
    return Math.max(0, sess.timerSeconds - Math.max(0, elapsed));
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ------------------------------------------------------------------
     CÁMARA REAL (MÓVIL DEL PAPARAZZI — SIN GUARDAR EN GALERÍA)
     ------------------------------------------------------------------ */
  const LIVECAM = window.FLASH_FAMA_LIVECAM;
  const videoEl = document.getElementById("papa-camera-video");
  const canvasEl = document.getElementById("papa-capture-canvas");
  const fallbackSceneEl = document.getElementById("papa-fallback-scene");
  const camStatusEl = document.getElementById("papa-camera-status");
  const camChipEl = document.getElementById("papa-cam-chip");
  const retryCamBtn = document.getElementById("papa-retry-cam-btn");
  const startCamBtn = document.getElementById("papa-start-cam-btn");
  const camGateEl = document.getElementById("papa-cam-gate");
  const camGateTitleEl = document.getElementById("papa-cam-gate-title");
  const camGateMsgEl = document.getElementById("papa-cam-gate-msg");
  const camErrorBoxEl = document.getElementById("papa-cam-error");
  const camGateCardEl = camGateEl ? camGateEl.querySelector(".cam-gate__card") : null;
  const flashFxEl = document.getElementById("papa-flash-fx");
  const txFeedbackEl = document.getElementById("papa-tx-feedback");

  const papaBroadcaster = LIVECAM
    ? LIVECAM.createBroadcaster({
        onStatusChange: ({ statusText }) => {
          if (camStatusEl && cameraReady) {
            camStatusEl.textContent = `Kamera piztuta · Zuzenekoa: ${statusText}`;
          }
        },
      })
    : null;

  function getPaparazziLiveChannelId() {
    return assignedPapaId === "paparazzi_rosalia" ? "cam_p2" : "cam_p1";
  }

  function isSecureCameraContext() {
    if (window.isSecureContext) return true;
    const h = window.location.hostname;
    return h === "localhost" || h === "127.0.0.1";
  }

  function ensureInlineVideoAttrs(el) {
    if (!el) return;
    el.muted = true;
    el.playsInline = true;
    el.autoplay = true;
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    el.setAttribute("muted", "");
  }

  function showPapaCamGate(title, message, errorDetailText) {
    if (camGateTitleEl) camGateTitleEl.textContent = title;
    if (camGateMsgEl) camGateMsgEl.textContent = message;
    if (camErrorBoxEl) {
      if (errorDetailText) {
        camErrorBoxEl.textContent = errorDetailText;
        camErrorBoxEl.classList.remove("is-hidden");
      } else {
        camErrorBoxEl.textContent = "";
        camErrorBoxEl.classList.add("is-hidden");
      }
    }
    if (camGateCardEl) camGateCardEl.classList.toggle("is-error", Boolean(errorDetailText));
    if (camGateEl) camGateEl.classList.remove("is-hidden");
  }

  function hidePapaCamGate() {
    if (camErrorBoxEl) {
      camErrorBoxEl.textContent = "";
      camErrorBoxEl.classList.add("is-hidden");
    }
    if (camGateCardEl) camGateCardEl.classList.remove("is-error");
    if (camGateEl) camGateEl.classList.add("is-hidden");
  }

  function preparePaparazziCamGate() {
    if (cameraStream) {
      cameraReady = true;
      hidePapaCamGate();
      if (videoEl) videoEl.classList.remove("is-hidden");
      if (fallbackSceneEl) fallbackSceneEl.classList.add("is-hidden");
      if (papaBroadcaster) {
        papaBroadcaster.start(getPaparazziLiveChannelId(), cameraStream, videoEl);
      }
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraFallback(
        "Kamerarako baimena blokeatuta dago.",
        "Ezin da kamera ireki: helbideak https:// izan behar du (https://flash-fama-huhezinema.netlify.app) eta Safari (iPhone) edo Chrome (Android) nabigatzailean ireki behar da."
      );
      return;
    }

    if (camStatusEl) camStatusEl.textContent = "Sakatu «Kamera piztu» kamera aktibatzeko";
    if (camChipEl) camChipEl.textContent = "KAMERAREN BISTA · ZAIN";
    showPapaCamGate(
      "Atzeko kamera prest",
      "Sakatu botoia atzeko kamera pizteko eta aukeratu «Baimendu».",
      ""
    );
  }

  async function startPaparazziCameraOnTap() {
    if (!videoEl) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraFallback(
        "Kamerarako sarbiderik ez.",
        "Kamerak https:// helbide segurua behar du (https://flash-fama-huhezinema.netlify.app) edo Safari (iPhone) / Chrome (Android) nabigatzailean ireki behar da."
      );
      return;
    }

    ensureInlineVideoAttrs(videoEl);
    if (camStatusEl) camStatusEl.textContent = "Kamerarako baimena eskatzen...";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      cameraStream = stream;
      videoEl.classList.remove("is-hidden");
      videoEl.srcObject = stream;
      await videoEl.play();
      cameraReady = true;
      hidePapaCamGate();
      if (fallbackSceneEl) fallbackSceneEl.classList.add("is-hidden");
      if (retryCamBtn) retryCamBtn.classList.add("is-hidden");
      if (camStatusEl) camStatusEl.textContent = "Kameraren bista konektatuta";
      if (camChipEl) camChipEl.textContent = "KAMERAREN BISTA · AKTIBO";
      if (papaBroadcaster) {
        papaBroadcaster.start(getPaparazziLiveChannelId(), cameraStream, videoEl);
      }
      acquireWakeLock();
    } catch (err) {
      const errName = (err && err.name) || "Errorea";
      const errMsg = (err && err.message) || "Ezin izan da kamera ireki";
      setCameraFallback(
        "Ezin izan da kamera ireki.",
        `Errore zehatza: ${errName} — ${errMsg}`
      );
    }
  }

  function stopPaparazziCamera() {
    if (papaBroadcaster) {
      papaBroadcaster.stop(true);
    }
    if (!cameraStream) return;
    cameraStream.getTracks().forEach((t) => t.stop());
    cameraStream = null;
    cameraReady = false;
    if (videoEl) videoEl.srcObject = null;
  }

  function setCameraFallback(message, errorDetailText = "") {
    cameraReady = false;
    if (videoEl) videoEl.classList.add("is-hidden");
    if (fallbackSceneEl) fallbackSceneEl.classList.remove("is-hidden");
    if (retryCamBtn) retryCamBtn.classList.remove("is-hidden");
    if (camStatusEl) camStatusEl.textContent = message;
    if (camChipEl) camChipEl.textContent = "KAMERAREN BISTA · ZAIN";
    showPapaCamGate(
      errorDetailText ? "Kameraren errorea" : "Atzeko kamera prest",
      message,
      errorDetailText
    );
  }

  function captureFrameDataUrl(papa) {
    if (!canvasEl) return "";
    const ctx = canvasEl.getContext("2d");
    const targetW = 640;
    const targetH = 400;
    canvasEl.width = targetW;
    canvasEl.height = targetH;

    if (cameraReady && videoEl && videoEl.videoWidth > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const scaleH = Math.round((vw / targetW) * targetH);
      const sy = Math.max(0, Math.floor((vh - scaleH) / 2));
      const sh = Math.min(vh, scaleH);
      ctx.drawImage(videoEl, 0, sy, vw, sh, 0, 0, targetW, targetH);
    } else {
      // Captura sintética limpia cuando no hay cámara física disponible
      ctx.fillStyle = "#07070d";
      ctx.fillRect(0, 0, targetW, targetH);

      const grad = ctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.5,
        20,
        targetW * 0.5,
        targetH * 0.5,
        270
      );
      grad.addColorStop(0, "rgba(255,255,255,0.28)");
      grad.addColorStop(0.5, "rgba(225,29,72,0.16)");
      grad.addColorStop(1, "rgba(5,5,8,0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, targetW, targetH);

      ctx.fillStyle = "#1f2233";
      ctx.beginPath();
      ctx.arc(targetW * 0.5, 115, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(targetW * 0.5 - 56, 160, 112, 165);

      ctx.fillStyle = "#fef08a";
      ctx.fillRect(targetW * 0.5 - 42, 200, 84, 16);
      ctx.fillRect(targetW * 0.5 - 42, 236, 84, 16);

      ctx.fillStyle = "#f9fafb";
      ctx.font = "bold 18px monospace";
      ctx.fillText(
        `PROBAKO ARGAZKIA · ${papa.targetCelebrity.toUpperCase()}`,
        20,
        34
      );
      ctx.fillStyle = "#9ca3af";
      ctx.font = "14px monospace";
      ctx.fillText(new Date().toLocaleTimeString("eu"), 20, 58);
    }

    // Memorian zuzenean esportatu (ez da inoiz mugikorreko galerian gordetzen)
    return canvasEl.toDataURL("image/jpeg", 0.65);
  }

  const shutterAnimEl = document.getElementById("papa-shutter-anim");
  const RING_CIRCUMFERENCE = 326.73;

  function vibrateDevice(pattern) {
    if (navigator && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(pattern);
      } catch {}
    }
  }

  function triggerShutterFlash() {
    if (flashFxEl) {
      flashFxEl.classList.add("is-flashing");
      requestAnimationFrame(() => {
        setTimeout(() => {
          flashFxEl.classList.remove("is-flashing");
        }, 65);
      });
    }
    if (shutterAnimEl) {
      shutterAnimEl.classList.remove("is-snapping");
      void shutterAnimEl.offsetWidth;
      shutterAnimEl.classList.add("is-snapping");
    }
  }

  if (retryCamBtn) {
    retryCamBtn.addEventListener("click", startPaparazziCameraOnTap);
  }
  if (startCamBtn) {
    startCamBtn.addEventListener("click", startPaparazziCameraOnTap);
  }

  /* ------------------------------------------------------------------
     OSPETSUAREN KAMERA PRIBATUA (STEALTH ZUZENEKOA · c1 / c2)
     ------------------------------------------------------------------ */
  const celebFrameEl = document.getElementById("celeb-frame");
  const celebRoleTitleEl = document.getElementById("celeb-role-title");
  const celebStatusBadgeEl = document.getElementById("celeb-status-badge");
  const celebVideoEl = document.getElementById("celeb-camera-video");
  const celebSetupCardEl = document.getElementById("celeb-setup-card");
  const celebStartBtn = document.getElementById("celeb-start-btn");
  const celebErrorMsgEl = document.getElementById("celeb-error-msg");
  const celebWakeStatusEl = document.getElementById("celeb-wake-status");
  const celebStealthLayerEl = document.getElementById("celeb-stealth-layer");
  const celebStealthConnEl = document.getElementById("celeb-stealth-conn");
  const celebStealthControlsEl = document.getElementById("celeb-stealth-controls");
  const celebRetryBtn = document.getElementById("celeb-retry-btn");
  const celebStopBtn = document.getElementById("celeb-stop-btn");

  let celebStream = null;
  let lastStealthTapAt = 0;

  const celebBroadcaster = LIVECAM
    ? LIVECAM.createBroadcaster({
        onStatusChange: ({ statusText, isOnline }) => {
          if (celebStatusBadgeEl) {
            celebStatusBadgeEl.textContent = statusText;
            celebStatusBadgeEl.classList.toggle("is-live", Boolean(isOnline));
          }
          if (celebStealthConnEl) celebStealthConnEl.textContent = statusText;
        },
      })
    : null;

  function renderCelebrityHeader() {
    const label =
      assignedCelebId === "rosalia"
        ? "Ospetsuaren kamera: Rosalía"
        : "Ospetsuaren kamera: Sebastián Yatra";
    if (celebRoleTitleEl) celebRoleTitleEl.textContent = label;
  }

  function showCelebError(msg) {
    if (!celebErrorMsgEl) return;
    celebErrorMsgEl.textContent = msg;
    celebErrorMsgEl.classList.remove("is-hidden");
  }

  async function startCelebrityLiveStream() {
    renderCelebrityHeader();
    if (celebErrorMsgEl) celebErrorMsgEl.classList.add("is-hidden");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCelebError(
        "Ezin da kamera ireki: helbideak https:// izan behar du (https://flash-fama-huhezinema.netlify.app) eta Safari (iPhone) edo Chrome (Android) nabigatzailean ireki behar da."
      );
      return;
    }

    ensureInlineVideoAttrs(celebVideoEl);
    if (celebStatusBadgeEl) celebStatusBadgeEl.textContent = "Kamerarako baimena eskatzen...";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      celebStream = stream;

      if (celebVideoEl) {
        celebVideoEl.classList.remove("is-hidden");
        celebVideoEl.srcObject = stream;
        await celebVideoEl.play();
      }

      acquireWakeLock();
      if (celebWakeStatusEl) {
        celebWakeStatusEl.textContent = "Pantaila piztuta mantenduko da joko osoan zehar.";
      }

      if (celebFrameEl) celebFrameEl.dataset.celebState = "stealth";
      if (celebSetupCardEl) celebSetupCardEl.classList.add("is-hidden");
      if (celebStealthLayerEl) celebStealthLayerEl.classList.remove("is-hidden");
      if (celebStealthControlsEl) celebStealthControlsEl.classList.add("is-hidden");

      const channelId = assignedCelebId === "rosalia" ? "cam_c2" : "cam_c1";
      if (celebBroadcaster) {
        celebBroadcaster.start(channelId, celebStream, celebVideoEl);
      }
    } catch (err) {
      const errName = (err && err.name) || "Errorea";
      const errMsg = (err && err.message) || "Ezin izan da kamera ireki";
      showCelebError(`Errore zehatza: ${errName} — ${errMsg}`);
      if (celebStatusBadgeEl) celebStatusBadgeEl.textContent = "Konexiorik gabe";
    }
  }

  function stopCelebrityLiveStream() {
    if (celebBroadcaster) celebBroadcaster.stop(true);
    if (celebStream) {
      celebStream.getTracks().forEach((t) => t.stop());
      celebStream = null;
    }
    if (celebVideoEl) celebVideoEl.srcObject = null;
    if (celebFrameEl) celebFrameEl.dataset.celebState = "ready";
    if (celebSetupCardEl) celebSetupCardEl.classList.remove("is-hidden");
    if (celebStealthLayerEl) celebStealthLayerEl.classList.add("is-hidden");
    if (celebStatusBadgeEl) {
      celebStatusBadgeEl.textContent = "Zuzeneko irudia itxaroten...";
      celebStatusBadgeEl.classList.remove("is-live");
    }
  }

  if (celebStartBtn) {
    celebStartBtn.addEventListener("click", startCelebrityLiveStream);
  }
  if (celebRetryBtn) {
    celebRetryBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      stopCelebrityLiveStream();
      startCelebrityLiveStream();
    });
  }
  if (celebStopBtn) {
    celebStopBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      stopCelebrityLiveStream();
    });
  }
  if (celebStealthLayerEl) {
    const toggleStealthControls = (evt) => {
      if (evt.target && evt.target.closest && evt.target.closest("button")) return;
      if (celebStealthControlsEl) {
        celebStealthControlsEl.classList.toggle("is-hidden");
      }
    };
    celebStealthLayerEl.addEventListener("dblclick", toggleStealthControls);
    celebStealthLayerEl.addEventListener("touchend", (evt) => {
      if (evt.target && evt.target.closest && evt.target.closest("button")) return;
      const now = Date.now();
      if (now - lastStealthTapAt < 350) {
        toggleStealthControls(evt);
        lastStealthTapAt = 0;
      } else {
        lastStealthTapAt = now;
      }
    });
  }

  /* ------------------------------------------------------------------
     SCREEN WAKE LOCK (EVITA BLOQUEO O ATENUACIÓN EN PARTIDA DE 20 MIN)
     ------------------------------------------------------------------ */
  const wakeChipEl = document.getElementById("papa-wake-chip");

  function setWakeStatus(text) {
    if (wakeChipEl) wakeChipEl.textContent = text;
  }

  async function acquireWakeLock() {
    if (!("wakeLock" in navigator)) {
      setWakeStatus("Pantaila piztuta: ez da bateragarria nabigatzaile honekin");
      return;
    }
    if (wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
      setWakeStatus("Pantaila piztuta: blokeoa desgaituta");
      wakeLockSentinel.addEventListener("release", () => {
        wakeLockSentinel = null;
        if (currentView === "paparazzi" && document.visibilityState === "visible") {
          setWakeStatus("Pantaila piztuta: berriz aktibatzen...");
        }
      });
    } catch {
      setWakeStatus("Pantaila piztuta: baimenaren zain");
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch {}
    wakeLockSentinel = null;
    setWakeStatus("Pantaila piztuta: zain");
  }

  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      (currentView === "paparazzi" || currentView === "celebrity" || currentView === "pantalla")
    ) {
      acquireWakeLock();
    }
  });

  const opsCamerasGridEl = document.getElementById("ops-cameras-grid");
  const opsToggleCamsBtn = document.getElementById("ops-toggle-cams-btn");
  const opsMonitorGrid = LIVECAM
    ? LIVECAM.createMonitorGrid({
        containerEl: opsCamerasGridEl,
        collapseBtn: opsToggleCamsBtn,
      })
    : null;

  /* ------------------------------------------------------------------
     NAVEGACIÓN ENTRE VISTAS
     ------------------------------------------------------------------ */
  function showView(viewKey) {
    if (lockedRole && LOCKED_ROLES[lockedRole]) {
      currentView = LOCKED_ROLES[lockedRole].view;
      if (LOCKED_ROLES[lockedRole].papaId) {
        assignedPapaId = LOCKED_ROLES[lockedRole].papaId;
      }
      if (LOCKED_ROLES[lockedRole].celebId) {
        assignedCelebId = LOCKED_ROLES[lockedRole].celebId;
      }
    } else {
      currentView = views[viewKey] ? viewKey : "landing";
    }

    sessionStorage.setItem(VIEW_STORAGE_KEY, currentView);
    document.body.dataset.activeView = currentView;

    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const nextUrl = lockedRole
          ? `/?role=${encodeURIComponent(lockedRole)}`
          : currentView === "landing"
          ? "/"
          : `/?view=${encodeURIComponent(currentView)}`;
        window.history.replaceState(null, "", nextUrl);
      } catch {}
    }

    Object.entries(views).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle("view--active", key === currentView);
    });

    if (previewNav) {
      previewNav.classList.toggle("is-hidden", currentView === "landing" || Boolean(lockedRole));
    }

    navPills.forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.viewTarget === currentView);
    });

    if (currentView === "paparazzi") {
      stopCelebrityLiveStream();
      if (opsMonitorGrid) opsMonitorGrid.stop();
      preparePaparazziCamGate();
      acquireWakeLock();
    } else if (currentView === "celebrity") {
      stopPaparazziCamera();
      if (opsMonitorGrid) opsMonitorGrid.stop();
      renderCelebrityHeader();
      acquireWakeLock();
    } else if (currentView === "realizacion") {
      stopPaparazziCamera();
      stopCelebrityLiveStream();
      releaseWakeLock();
      if (opsMonitorGrid) opsMonitorGrid.start();
    } else if (currentView === "pantalla") {
      stopPaparazziCamera();
      stopCelebrityLiveStream();
      if (opsMonitorGrid) opsMonitorGrid.stop();
      acquireWakeLock();
    } else {
      stopPaparazziCamera();
      stopCelebrityLiveStream();
      if (opsMonitorGrid) opsMonitorGrid.stop();
      releaseWakeLock();
    }

    renderAll(syncClient.getState());
  }

  document.querySelectorAll("[data-view-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.assignPapa) {
        assignedPapaId = btn.dataset.assignPapa;
        localStorage.setItem(ROLE_STORAGE_KEY, assignedPapaId);
      }
      showView(btn.dataset.viewTarget);
    });
  });

  document.querySelectorAll('[data-action="go-home"]').forEach((btn) => {
    btn.addEventListener("click", () => showView("landing"));
  });

  /* ------------------------------------------------------------------
     RENDERIZADO VISTA 1: MÓVIL DEL PAPARAZZI
     ------------------------------------------------------------------ */
  const phoneFrame = document.getElementById("phone-frame");
  const papaRoleBtns = document.querySelectorAll("[data-papa-role]");
  const papaTargetNameEl = document.getElementById("papa-target-name");
  const papaShotsTextEl = document.getElementById("papa-shots-text");
  const papaCooldownTimerEl = document.getElementById("papa-cooldown-timer");
  const papaCooldownRingFillEl = document.getElementById("papa-cooldown-ring-fill");
  const papaCooldownReadyTextEl = document.getElementById("papa-cooldown-ready-text");
  const papaPenaltyTimerEl = document.getElementById("papa-penalty-timer");
  const papaPenaltySubEl = document.getElementById("papa-penalty-sub");
  let lastPenaltyLockKey = null;
  let lastUiState = "active";
  const papaLockedTitleEl = document.getElementById("papa-locked-title");
  const papaLockedDescEl = document.getElementById("papa-locked-desc");
  const burstPip1 = document.getElementById("burst-pip-1");
  const burstPip2 = document.getElementById("burst-pip-2");
  const burstCountTextEl = document.getElementById("burst-count-text");
  const papaActShortEl = document.getElementById("papa-act-short");
  const papaTimerShortEl = document.getElementById("papa-timer-short");
  const papaShutterBtn = document.getElementById("papa-shutter-btn");

  papaRoleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (lockedRole) return;
      assignedPapaId = btn.dataset.papaRole;
      localStorage.setItem(ROLE_STORAGE_KEY, assignedPapaId);
      if (cameraStream && papaBroadcaster) {
        papaBroadcaster.start(getPaparazziLiveChannelId(), cameraStream, videoEl);
      }
      renderPaparazziView(syncClient.getState());
    });
  });

  if (papaShutterBtn) {
    papaShutterBtn.addEventListener("click", async () => {
      if (isShooting) return;
      const state = syncClient.getState();
      const papa = state.paparazzis[assignedPapaId];
      const now = Date.now();
      if (!papa || state.session.controlsLocked) return;
      if (papa.shotsRemaining <= 0) return;
      if (papa.cooldownUntil && now < papa.cooldownUntil) return;
      if (papa.penaltyUntil && now < papa.penaltyUntil) return;

      isShooting = true;
      papaShutterBtn.disabled = true;
      try {
        const willTriggerBurstCooldown =
          papa.burstCount + 1 >= papa.burstSize && papa.shotsRemaining - 1 > 0;
        vibrateDevice(willTriggerBurstCooldown ? [35, 45, 75] : 25);
        triggerShutterFlash();
        const imageUrl = captureFrameDataUrl(papa);
        if (txFeedbackEl) txFeedbackEl.textContent = "Bidaltzen...";
        const res = await syncClient.dispatch({
          type: "SUBMIT_PHOTO",
          paparazziId: assignedPapaId,
          imageUrl,
        });
        if (txFeedbackEl) {
          txFeedbackEl.textContent = res.queued
            ? "Konexiorik gabe — argazkiak ilaran gordetzen..."
            : "Argazkia Errealizazio-panelera bidali da";
        }
      } finally {
        isShooting = false;
        papaShutterBtn.disabled = false;
      }
    });
  }

  function renderPaparazziView(state) {
    const papa = state.paparazzis[assignedPapaId] || state.paparazzis.paparazzi_yatra;
    const now = Date.now();

    papaRoleBtns.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.papaRole === papa.id);
    });

    if (papaTargetNameEl) papaTargetNameEl.textContent = `Helburua: ${papa.targetCelebrity}`;
    if (papaShotsTextEl) {
      papaShotsTextEl.textContent = `${papa.shotsRemaining} / ${papa.maxShots} argazki`;
    }
    const romanActs = { 1: "I.", 2: "II.", 3: "III." };
    if (papaActShortEl) {
      papaActShortEl.textContent = `${romanActs[state.session.currentAct] || "II."} EKITALDIA`;
    }
    if (papaTimerShortEl) {
      papaTimerShortEl.textContent = formatClock(getLiveTimerSeconds(state));
    }

    const activeBurstUsed =
      papa.cooldownUntil && now < papa.cooldownUntil ? papa.burstSize : papa.burstCount;
    const remBurst = Math.max(0, papa.burstSize - activeBurstUsed);
    if (burstPip1) burstPip1.classList.toggle("is-ready", remBurst >= 1);
    if (burstPip2) burstPip2.classList.toggle("is-ready", remBurst >= 2);
    if (burstCountTextEl) {
      burstCountTextEl.textContent = `Segida: ${activeBurstUsed} / ${papa.burstSize}`;
    }

    // Blokeo-egoera lehenetsia zehaztu
    let uiState = "active";
    if (state.session.controlsLocked) {
      uiState = "locked";
      if (papaLockedTitleEl) {
        papaLockedTitleEl.textContent = state.session.winner
          ? "Partida amaitu da · III. ekitaldia"
          : "Denbora amaitu da (00:00)";
      }
      if (papaLockedDescEl) {
        papaLockedDescEl.textContent =
          state.session.winReason ||
          "Kontrolak blokeatuta daude. Adi aretoko pantaila erraldoira.";
      }
    } else if (papa.penaltyUntil && now < papa.penaltyUntil) {
      uiState = "penalty";
      const remSec = Math.ceil((papa.penaltyUntil - now) / 1000);
      if (papaPenaltyTimerEl) papaPenaltyTimerEl.textContent = formatClock(remSec);
      if (papaPenaltySubEl) {
        papaPenaltySubEl.textContent = `Atxikita: ${remSec} s · Obturadorea blokeatuta`;
      }
      const lockKey = `${papa.id}:${papa.penaltyUntil}`;
      if (lastPenaltyLockKey !== lockKey) {
        lastPenaltyLockKey = lockKey;
        vibrateDevice([100, 60, 100]);
      }
    } else if (papa.cooldownUntil && now < papa.cooldownUntil) {
      uiState = "cooldown";
      const remMs = papa.cooldownUntil - now;
      const remSec = Math.ceil(remMs / 1000);
      if (papaCooldownTimerEl) papaCooldownTimerEl.textContent = formatClock(remSec);
      if (papaCooldownReadyTextEl) {
        papaCooldownReadyTextEl.textContent = `${remSec} s barru prest · Ez da kopiarik gordetzen galerian`;
      }
      if (papaCooldownRingFillEl) {
        const progress = Math.max(0, Math.min(1, (30000 - remMs) / 30000));
        papaCooldownRingFillEl.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - progress)
        );
      }
    } else if (papa.shotsRemaining <= 0) {
      uiState = "locked";
      if (lastUiState !== "locked") vibrateDevice([70, 40, 70]);
      if (papaLockedTitleEl) papaLockedTitleEl.textContent = "Ez duzu argazki gehiagorik (0 / 20)";
      if (papaLockedDescEl) {
        papaLockedDescEl.textContent =
          "Partidako 20 argazkiak agortu dituzu. Lagundu walkie-talkie bidez edo itxaron amaierara.";
      }
    }

    lastUiState = uiState;
    if (phoneFrame) phoneFrame.dataset.state = uiState;
  }

  /* ------------------------------------------------------------------
     RENDERIZADO VISTA 2: PANEL DE REALIZACIÓN
     ------------------------------------------------------------------ */
  const actTabs = document.querySelectorAll("[data-act-tab]");
  const opsTimerLabelEl = document.getElementById("ops-timer-label");
  const opsTimerClockEl = document.getElementById("ops-timer-clock");
  const opsActBannerEl = document.getElementById("ops-act-banner");
  const opsPendingPillEl = document.getElementById("ops-pending-pill");
  const opsPhotoQueueEl = document.getElementById("ops-photo-queue");
  const opsMissionsContainerEl = document.getElementById("ops-missions-container");
  const opsMissionsBadgeEl = document.getElementById("ops-missions-badge");
  const opsPapaControlsEl = document.getElementById("ops-paparazzi-controls");
  const opsScoreFamososEl = document.getElementById("ops-score-famosos");
  const opsScorePapaEl = document.getElementById("ops-score-paparazzis");
  const opsLivesSummaryEl = document.getElementById("ops-lives-summary");
  const opsLockBadgeEl = document.getElementById("ops-lock-badge");
  const opsWinnerBadgeEl = document.getElementById("ops-winner-badge");
  const opsFinaleCardEl = document.getElementById("ops-finale-card");
  const opsFinaleHintEl = document.getElementById("ops-finale-hint");

  const opsBtnStart = document.getElementById("ops-btn-start");
  const opsBtnPause = document.getElementById("ops-btn-pause");
  const opsBtnReset = document.getElementById("ops-btn-reset");
  const opsBtnNewMatch = document.getElementById("ops-btn-new-match");
  const opsWinPapaBtn = document.getElementById("ops-win-paparazzis");
  const opsWinFamososBtn = document.getElementById("ops-win-famosos");
  const opsSoundToggleBtn = document.getElementById("ops-sound-toggle");
  const opsTopPendingBtn = document.getElementById("ops-top-pending-btn");
  const opsTopPendingCountEl = document.getElementById("ops-top-pending-count");
  const opsQueueSectionEl = document.getElementById("ops-queue-section");
  const opsPhotoToastEl = document.getElementById("ops-photo-toast");
  const opsToastThumbEl = document.getElementById("ops-toast-thumb");
  const opsToastTitleEl = document.getElementById("ops-toast-title");
  const opsToastMetaEl = document.getElementById("ops-toast-meta");
  const opsToastJumpBtn = document.getElementById("ops-toast-jump-btn");
  const opsToastCloseBtn = document.getElementById("ops-toast-close-btn");

  let lastQueueSignature = "";
  let lastMissionsSignature = "";
  let queueInitialized = false;
  const seenPhotoIds = new Set();
  const highlightedPhotoIds = new Set();
  let toastHideTimer = null;
  let lastToastPhotoId = null;

  const OPS_MUTE_STORAGE_KEY = "flash_fama_ops_sound_muted_v1";
  let opsSoundMuted = localStorage.getItem(OPS_MUTE_STORAGE_KEY) === "1";
  let opsAudioCtx = null;

  function ensureOpsAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!opsAudioCtx) {
      try {
        opsAudioCtx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (opsAudioCtx.state === "suspended") {
      opsAudioCtx.resume().catch(() => {});
    }
    return opsAudioCtx;
  }

  function playNewPhotoAlertSound() {
    if (opsSoundMuted) return;
    const ctx = ensureOpsAudioCtx();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;

      // Kamera-obturadorearen klik laburra
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(1600, t);
      clickOsc.frequency.exponentialRampToValueAtTime(280, t + 0.045);
      clickGain.gain.setValueAtTime(0.18, t);
      clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickOsc.start(t);
      clickOsc.stop(t + 0.055);

      // Jakinarazpen-soinu argia ("ping" bikoitza)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(880, t + 0.06);
      osc1.frequency.setValueAtTime(1318.5, t + 0.14);
      gain1.gain.setValueAtTime(0.001, t + 0.06);
      gain1.gain.linearRampToValueAtTime(0.22, t + 0.075);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(t + 0.06);
      osc1.stop(t + 0.44);
    } catch {}
  }

  function updateSoundToggleUi() {
    if (!opsSoundToggleBtn) return;
    opsSoundToggleBtn.classList.toggle("is-muted", opsSoundMuted);
    opsSoundToggleBtn.setAttribute("aria-pressed", String(!opsSoundMuted));
    opsSoundToggleBtn.textContent = opsSoundMuted
      ? "🔇 Soinua: Isilduta"
      : "🔔 Soinua: Piztuta";
  }

  if (views.realizacion) {
    views.realizacion.addEventListener(
      "pointerdown",
      () => {
        ensureOpsAudioCtx();
      },
      { passive: true }
    );
  }

  if (opsSoundToggleBtn) {
    updateSoundToggleUi();
    opsSoundToggleBtn.addEventListener("click", () => {
      opsSoundMuted = !opsSoundMuted;
      localStorage.setItem(OPS_MUTE_STORAGE_KEY, opsSoundMuted ? "1" : "0");
      updateSoundToggleUi();
      if (!opsSoundMuted) {
        ensureOpsAudioCtx();
        playNewPhotoAlertSound();
      }
    });
  }

  function scrollToPhotoQueue(photoId) {
    const targetCard = photoId
      ? opsPhotoQueueEl && opsPhotoQueueEl.querySelector(`[data-photo-card-id="${photoId}"]`)
      : null;
    const scrollTarget = targetCard || opsQueueSectionEl || opsPhotoQueueEl;
    if (scrollTarget && scrollTarget.scrollIntoView) {
      scrollTarget.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function hideOpsPhotoToast() {
    clearTimeout(toastHideTimer);
    if (opsPhotoToastEl) opsPhotoToastEl.classList.add("is-hidden");
  }

  function showOpsPhotoToast(photo) {
    if (!opsPhotoToastEl || !photo) return;
    lastToastPhotoId = photo.id;
    if (opsToastThumbEl) {
      if (photo.imageUrl) {
        opsToastThumbEl.src = photo.imageUrl;
        opsToastThumbEl.classList.remove("is-hidden");
      } else {
        opsToastThumbEl.classList.add("is-hidden");
      }
    }
    if (opsToastTitleEl) {
      opsToastTitleEl.textContent = `📸 Argazki berria jaso da: ${photo.paparazziLabel}!`;
    }
    if (opsToastMetaEl) {
      opsToastMetaEl.textContent = `Helburua: ${photo.targetCelebrity} · #${photo.shotNumber} argazkia (${photo.timeDisplay || ""})`;
    }
    opsPhotoToastEl.classList.remove("is-hidden");
    clearTimeout(toastHideTimer);
    toastHideTimer = setTimeout(hideOpsPhotoToast, 4800);
  }

  if (opsToastJumpBtn) {
    opsToastJumpBtn.addEventListener("click", () => {
      scrollToPhotoQueue(lastToastPhotoId);
      hideOpsPhotoToast();
    });
  }
  if (opsToastCloseBtn) {
    opsToastCloseBtn.addEventListener("click", hideOpsPhotoToast);
  }
  if (opsTopPendingBtn) {
    opsTopPendingBtn.addEventListener("click", () => scrollToPhotoQueue(null));
  }

  actTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      syncClient.dispatch({ type: "SET_ACT", act: Number(tab.dataset.actTab) });
    });
  });

  if (opsBtnStart) {
    opsBtnStart.addEventListener("click", () => syncClient.dispatch({ type: "TIMER_START" }));
  }
  if (opsBtnPause) {
    opsBtnPause.addEventListener("click", () => syncClient.dispatch({ type: "TIMER_PAUSE" }));
  }
  if (opsBtnReset) {
    opsBtnReset.addEventListener("click", () => syncClient.dispatch({ type: "TIMER_RESET" }));
  }
  if (opsBtnNewMatch) {
    opsBtnNewMatch.addEventListener("click", () => {
      if (window.confirm("Ziur partida berrabiarazi nahi duzula?")) {
        syncClient.dispatch({ type: "NEW_MATCH" });
      }
    });
  }
  if (opsWinPapaBtn) {
    opsWinPapaBtn.addEventListener("click", () => {
      syncClient.dispatch({
        type: "DECLARE_WINNER",
        winner: "paparazzis",
        reason: "Errealizaziotik aktibatutako amaiera: Leherketa mediatikoa.",
      });
    });
  }
  if (opsWinFamososBtn) {
    opsWinFamososBtn.addEventListener("click", () => {
      syncClient.dispatch({
        type: "DECLARE_WINNER",
        winner: "famosos",
        reason: "Errealizaziotik aktibatutako amaiera: Prentsa kanporatua eta festa pribatua.",
      });
    });
  }

  function renderRealizacionView(state) {
    const sess = state.session;
    const now = Date.now();
    const liveSeconds = getLiveTimerSeconds(state);

    actTabs.forEach((tab) => {
      const isCurrent = Number(tab.dataset.actTab) === Number(sess.currentAct);
      tab.classList.toggle("is-active", isCurrent);
      tab.setAttribute("aria-selected", String(isCurrent));
    });

    if (opsTimerLabelEl) opsTimerLabelEl.textContent = "GERATZEN DEN DENBORA";
    if (opsTimerClockEl) opsTimerClockEl.textContent = formatClock(liveSeconds);

    if (opsBtnStart) opsBtnStart.disabled = sess.controlsLocked || sess.timerRunning || liveSeconds <= 0;
    if (opsBtnPause) opsBtnPause.disabled = !sess.timerRunning;

    if (opsActBannerEl) {
      if (sess.winner) {
        opsActBannerEl.innerHTML = `<strong>III. ekitaldia · Irabazlea: ${
          sess.winner === "paparazzis" ? "Paparazziak" : "Ospetsuak"
        }</strong> — ${escapeHtml(sess.winReason)} (Kontrolak blokeatuta)`;
      } else if (sess.timeExpired) {
        opsActBannerEl.innerHTML =
          "<strong>Denbora amaitu da (00:00) · III. ekitaldia aktibatuta</strong> — Joko-kontrolak blokeatuta daude. Aukeratu amaiera eskuz «III. ekitaldia: Amaiera eta berdinketa haustea» atalean.";
      } else {
        opsActBannerEl.innerHTML = `<strong>${escapeHtml(sess.actLabel)}</strong> — ${
          sess.timerRunning ? "Kronometroa martxan." : "Kronometroa pausatuta."
        } Helburua: 4 puntu.`;
      }
    }

    if (opsScoreFamososEl) opsScoreFamososEl.textContent = `${sess.famososScore} / 4`;
    if (opsScorePapaEl) opsScorePapaEl.textContent = `${sess.paparazzisScore} / 4`;
    if (opsLivesSummaryEl) {
      opsLivesSummaryEl.textContent = `Geratzen diren bizitzak: Sebastián Yatra ${state.celebrities.yatra.lives} · Rosalía ${state.celebrities.rosalia.lives}`;
    }
    if (opsLockBadgeEl) {
      opsLockBadgeEl.textContent = sess.controlsLocked ? "BLOKEATUTA (III. EKITALDIA)" : "JOKOAN";
    }

    if (opsWinnerBadgeEl) {
      opsWinnerBadgeEl.textContent = sess.winner
        ? sess.winner === "paparazzis"
          ? "Paparazzien garaipena"
          : "Ospetsuen garaipena"
        : sess.timeExpired
        ? "Berdinketa hautsi behar da"
        : "Eskuzkoa";
    }
    if (opsFinaleCardEl) {
      opsFinaleCardEl.classList.toggle("ops-card--tiebreak", Boolean(sess.timeExpired && !sess.winner));
    }
    if (opsFinaleHintEl) {
      opsFinaleHintEl.textContent = sess.timeExpired && !sess.winner
        ? "Denbora 00:00ra iritsi da. Erabaki eskuz zein taldek irabazi duen edo aktibatu amaiera aretoko pantailan."
        : "4 puntura iristean edo 00:00ra heltzean aktibatzen da automatikoki. Erabili botoi hauek eskuz ixteko edo berdinketa hausteko.";
    }

    // Jasotako argazkien ilara
    const pendingCount = state.photos.filter((p) => p.status === "pending").length;
    if (opsPendingPillEl) {
      opsPendingPillEl.textContent =
        pendingCount > 0 ? `${pendingCount} zain berrikusteko` : "0 zain";
      opsPendingPillEl.classList.toggle("is-pulsing", pendingCount > 0);
    }
    if (opsTopPendingBtn && opsTopPendingCountEl) {
      opsTopPendingCountEl.textContent = String(pendingCount);
      opsTopPendingBtn.classList.toggle("is-hidden", pendingCount === 0);
    }

    const newlyArrivedPhotos = [];
    if (queueInitialized) {
      for (const p of state.photos) {
        if (!seenPhotoIds.has(p.id)) {
          seenPhotoIds.add(p.id);
          if (p.status === "pending") {
            newlyArrivedPhotos.push(p);
            highlightedPhotoIds.add(p.id);
            const removeId = p.id;
            setTimeout(() => {
              highlightedPhotoIds.delete(removeId);
            }, 4800);
          }
        }
      }
    } else {
      state.photos.forEach((p) => seenPhotoIds.add(p.id));
    }

    if (newlyArrivedPhotos.length > 0) {
      showOpsPhotoToast(newlyArrivedPhotos[0]);
      playNewPhotoAlertSound();
    }

    if (state.photos.length === 0) {
      highlightedPhotoIds.clear();
      hideOpsPhotoToast();
    }

    const queueSig = state.photos
      .map((p) => `${p.id}:${p.status}:${p.escalationLevel || ""}`)
      .join("|") + `|lock:${sess.controlsLocked}`;

    if (opsPhotoQueueEl && queueSig !== lastQueueSignature) {
      lastQueueSignature = queueSig;

      if (state.photos.length === 0) {
        opsPhotoQueueEl.innerHTML = `
          <div class="photo-empty">
            Ez dago balioztatzeko argazkirik. Paparazziek mugikorretik argazkia ateratzean berehala agertuko dira hemen.
          </div>
        `;
      } else {
        opsPhotoQueueEl.innerHTML = state.photos
          .map((photo) => {
            const mediaHtml = photo.imageUrl
              ? `<img src="${photo.imageUrl}" alt="${escapeHtml(photo.targetCelebrity)} helburuaren argazkia" class="photo-card__img" />`
              : window.renderMockClubPhotoSvg("yatra-flash");

            const statusLabel =
              photo.status === "validated"
                ? `Balioztatuta · ${photo.escalationLevel}. argazkia (+1 PUNTU PAPARAZZIENTZAT)`
                : photo.status === "discarded"
                ? "Baztertuta (ARGAZKIA GASTATUTA · 0 PUNTU)"
                : "Zain";

            const actionsDisabled = sess.controlsLocked || photo.status !== "pending";
            const isHighlighted = highlightedPhotoIds.has(photo.id);

            return `
              <article
                class="photo-card ${isHighlighted ? "photo-card--entering photo-card--highlight" : ""}"
                data-photo-card-id="${escapeHtml(photo.id)}"
                data-mock-decision="${photo.status}"
              >
                <div class="photo-card__media">
                  ${mediaHtml}
                  <div class="photo-card__tag-row">
                    <span class="photo-tag">${escapeHtml(photo.paparazziLabel)}</span>
                    <span class="photo-tag photo-tag--target">${escapeHtml(photo.targetCelebrity)}</span>
                  </div>
                </div>
                <div class="photo-card__body">
                  <div class="photo-card__meta">
                    <span>#${photo.shotNumber} argazkia · Segida: ${photo.burstSlot} / 2</span>
                    <span>${escapeHtml(photo.timeDisplay || "")}</span>
                  </div>
                  <div class="vest-check-note">
                    <strong>Distira egiten al du txaleko islatzaileak?</strong>
                    <span>1 segundoko eskuzko berrikuspena</span>
                  </div>
                  <div class="photo-card__status-mock">${statusLabel}</div>
                  <div class="photo-card__actions">
                    <button
                      type="button"
                      class="btn btn-validate"
                      data-review-id="${escapeHtml(photo.id)}"
                      data-review-decision="validated"
                      ${actionsDisabled ? "disabled" : ""}
                    >
                      ✓ Balioztatu
                    </button>
                    <button
                      type="button"
                      class="btn btn-discard"
                      data-review-id="${escapeHtml(photo.id)}"
                      data-review-decision="discarded"
                      ${actionsDisabled ? "disabled" : ""}
                    >
                      ✕ Baztertu
                    </button>
                  </div>
                </div>
              </article>
            `;
          })
          .join("");

        opsPhotoQueueEl.querySelectorAll("[data-review-id]").forEach((btn) => {
          btn.addEventListener("click", () => {
            syncClient.dispatch({
              type: "REVIEW_PHOTO",
              photoId: btn.dataset.reviewId,
              decision: btn.dataset.reviewDecision,
            });
          });
        });
      }
      queueInitialized = true;
    }

    // Misioen zerrendak (4 + 4)
    if (opsMissionsBadgeEl) {
      opsMissionsBadgeEl.textContent = `${sess.famososScore} / 4 puntu`;
    }

    const missionsSig = Object.values(state.celebrities)
      .map((c) => `${c.id}:${c.lives}:${c.missions.map((m) => (m.completed ? 1 : 0)).join("")}`)
      .join("|") + `|lock:${sess.controlsLocked}`;

    if (opsMissionsContainerEl && missionsSig !== lastMissionsSignature) {
      lastMissionsSignature = missionsSig;
      opsMissionsContainerEl.innerHTML = Object.values(state.celebrities)
        .map(
          (celeb) => `
          <div class="mission-group">
            <div class="mission-group__head">
              <h3>${escapeHtml(celeb.name)} (Bizitzak: ${celeb.lives}/${celeb.maxLives})</h3>
              <span>${escapeHtml(celeb.rumor)}</span>
            </div>
            <div class="mission-list">
              ${celeb.missions
                .map(
                  (mission) => `
                <label class="mission-item">
                  <input
                    type="checkbox"
                    data-mission-celeb="${escapeHtml(celeb.id)}"
                    data-mission-id="${escapeHtml(mission.id)}"
                    ${mission.completed ? "checked" : ""}
                    ${sess.controlsLocked ? "disabled" : ""}
                  />
                  <span>
                    <strong>${escapeHtml(mission.title)}</strong>
                    <small>${escapeHtml(mission.detail)}</small>
                  </span>
                </label>
              `
                )
                .join("")}
            </div>
          </div>
        `
        )
        .join("");

      opsMissionsContainerEl.querySelectorAll("input[type='checkbox']").forEach((box) => {
        box.addEventListener("change", () => {
          syncClient.dispatch({
            type: "TOGGLE_MISSION",
            celebrityKey: box.dataset.missionCeleb,
            missionId: box.dataset.missionId,
            completed: box.checked,
          });
        });
      });
    }

    // Paparazzien zigor-kontrolak
    if (opsPapaControlsEl) {
      opsPapaControlsEl.innerHTML = Object.values(state.paparazzis)
        .map((p) => {
          let statusTxt = "Aktibo";
          if (p.penaltyUntil && now < p.penaltyUntil) {
            statusTxt = `Atxikita: ${Math.ceil((p.penaltyUntil - now) / 1000)} s`;
          } else if (p.cooldownUntil && now < p.cooldownUntil) {
            statusTxt = `Igotzen (${Math.ceil((p.cooldownUntil - now) / 1000)} s)`;
          } else if (p.shotsRemaining <= 0) {
            statusTxt = "Argazkirik gabe";
          }

          return `
            <div class="penalty-row">
              <div>
                <strong>${escapeHtml(p.label)} · ${escapeHtml(p.targetCelebrity)}</strong>
                <small>${p.shotsRemaining} / ${p.maxShots} argazki · ${statusTxt}</small>
              </div>
              <button
                type="button"
                class="btn btn--sm btn--danger"
                data-penalize-papa="${escapeHtml(p.id)}"
                ${sess.controlsLocked ? "disabled" : ""}
              >
                Zigortu (1 min)
              </button>
            </div>
          `;
        })
        .join("");

      opsPapaControlsEl.querySelectorAll("[data-penalize-papa]").forEach((btn) => {
        btn.addEventListener("click", () => {
          syncClient.dispatch({
            type: "PENALIZE_PAPARAZZI",
            paparazziId: btn.dataset.penalizePapa,
          });
        });
      });
    }
  }

  /* ------------------------------------------------------------------
     RENDERIZADO VISTA 3: PANTALLA GIGANTE DE LA SALA (16:9)
     ------------------------------------------------------------------ */
  const stageRootEl = document.getElementById("stage-root");
  const stageLivePillEl = document.getElementById("stage-live-pill");
  const stageActSubtitleEl = document.getElementById("stage-act-subtitle");
  const stageClockLabelEl = document.getElementById("stage-clock-label");
  const stageClockTimeEl = document.getElementById("stage-clock-time");
  const stageFamososSubEl = document.getElementById("stage-famosos-sub");
  const stageFamososPipsEl = document.getElementById("stage-famosos-pips");
  const stageFamososScoreEl = document.getElementById("stage-famosos-score");
  const stagePapaScoreEl = document.getElementById("stage-papa-score");
  const stagePapaPipsEl = document.getElementById("stage-papa-pips");
  const stagePapaSubEl = document.getElementById("stage-papa-sub");

  const stageTabloidFrameEl = document.getElementById("stage-tabloid-frame");
  const tabloidEscalationBadgeEl = document.getElementById("tabloid-escalation-badge");
  const tabloidPhotoSlotEl = document.getElementById("tabloid-photo-slot");
  const tabloidCaptionEl = document.getElementById("tabloid-photo-caption");
  const tabloidBreakingPillEl = document.getElementById("tabloid-breaking-pill");
  const tabloidTargetTagEl = document.getElementById("tabloid-target-tag");
  const tabloidHeadlineEl = document.getElementById("tabloid-headline");
  const tabloidSubheadEl = document.getElementById("tabloid-subhead");
  const tabloidTrendEl = document.getElementById("tabloid-trend");
  const tabloidAlarmEl = document.getElementById("tabloid-alarm");
  const tabloidViralityEl = document.getElementById("tabloid-virality");

  const stageFinaleFrameEl = document.getElementById("stage-finale-frame");
  const stageFinaleKickerEl = document.getElementById("stage-finale-kicker");
  const stageFinaleTitleEl = document.getElementById("stage-finale-title");
  const stageFinaleDescEl = document.getElementById("stage-finale-desc");
  const stageFinaleCollageEl = document.getElementById("stage-finale-collage");
  const stagePressStatementEl = document.getElementById("stage-press-statement");
  const stageFlashWipeEl = document.getElementById("stage-flash-wipe");
  const tabloidPhotoBoxEl = document.querySelector(".tabloid-photo-box");
  const tabloidCopyEl = document.querySelector(".tabloid-copy");

  let lastStagePhotoId = "__init__";

  function triggerTabloidValidationFx() {
    if (stageFlashWipeEl) {
      stageFlashWipeEl.classList.remove("is-wiping");
      void stageFlashWipeEl.offsetWidth;
      stageFlashWipeEl.classList.add("is-wiping");
    }
    if (tabloidPhotoBoxEl) {
      tabloidPhotoBoxEl.classList.remove("is-slamming");
      void tabloidPhotoBoxEl.offsetWidth;
      tabloidPhotoBoxEl.classList.add("is-slamming");
    }
    if (tabloidCopyEl) {
      tabloidCopyEl.classList.remove("is-revealing");
      void tabloidCopyEl.offsetWidth;
      tabloidCopyEl.classList.add("is-revealing");
    }
  }

  function renderPantallaView(state) {
    const sess = state.session;
    const liveSeconds = getLiveTimerSeconds(state);

    if (stageClockTimeEl) stageClockTimeEl.textContent = formatClock(liveSeconds);
    if (stageClockLabelEl) {
      stageClockLabelEl.textContent = sess.timerRunning
        ? "GERATZEN DEN DENBORA"
        : sess.timeExpired
        ? "DENBORA AMAITU DA"
        : "GERATZEN DEN DENBORA (PAUSATUTA)";
    }
    if (stageActSubtitleEl) {
      stageActSubtitleEl.textContent = `HUHEZINEMA AFTERPARTY · ${sess.actLabel.toUpperCase()}`;
    }
    if (stageLivePillEl) {
      stageLivePillEl.innerHTML = sess.winner
        ? `<span class="pulse-dot"></span> III. EKITALDIA: AMAIERA`
        : `<span class="pulse-dot"></span> ZUZENEAN · ${escapeHtml(sess.actLabel.toUpperCase())}`;
    }

    // Markagailuak 4 puntura
    if (stageFamososScoreEl) {
      stageFamososScoreEl.innerHTML = `${sess.famososScore} <small>/ 4</small>`;
    }
    if (stageFamososSubEl) {
      stageFamososSubEl.textContent = `Osatutako misioak: ${sess.famososScore} / 4 · Geratzen diren bizitzak: Sebastián Yatra ${state.celebrities.yatra.lives} | Rosalía ${state.celebrities.rosalia.lives}`;
    }
    if (stageFamososPipsEl) {
      stageFamososPipsEl.querySelectorAll(".score-pip").forEach((pip, idx) => {
        pip.classList.toggle("is-filled-amber", idx < sess.famososScore);
      });
    }

    if (stagePapaScoreEl) {
      stagePapaScoreEl.innerHTML = `${sess.paparazzisScore} <small>/ 4</small>`;
    }
    if (stagePapaSubEl) stagePapaSubEl.textContent = `${sess.paparazzisScore} / 4`;
    if (stagePapaPipsEl) {
      stagePapaPipsEl.querySelectorAll(".score-pip").forEach((pip, idx) => {
        pip.classList.toggle("is-filled-red", idx < sess.paparazzisScore);
      });
    }

    // III. ekitaldiko amaiera irabazlea badago
    if (sess.winner) {
      if (stageTabloidFrameEl) stageTabloidFrameEl.classList.add("is-hidden");
      if (stageFinaleFrameEl) {
        stageFinaleFrameEl.classList.remove("is-hidden");
        stageFinaleFrameEl.classList.toggle(
          "finale-frame--paparazzis",
          sess.winner === "paparazzis"
        );
        stageFinaleFrameEl.classList.toggle(
          "finale-frame--famosos",
          sess.winner === "famosos"
        );
      }
      if (stageRootEl) stageRootEl.dataset.finale = sess.winner;
      if (views.pantalla) views.pantalla.dataset.finale = sess.winner;

      if (sess.winner === "paparazzis") {
        if (stageFinaleKickerEl) stageFinaleKickerEl.textContent = "III. EKITALDIA: AMAIERA · ALERTA GORRIA";
        if (stageFinaleTitleEl) {
          stageFinaleTitleEl.textContent = "PAPARAZZIEN GARAIPENA: LEHERKETA MEDIATIKOA";
        }
        if (stageFinaleDescEl) {
          stageFinaleDescEl.textContent =
            "Esklusiba HUHEZINEMAko pantaila guztietan zabaldu da. Testuingururik gabeko lau flash distira nahikoa izan dira algoritmoak epaia eman dezan.";
        }
        if (stagePressStatementEl) stagePressStatementEl.classList.add("is-hidden");
        const validatedPhotos = state.photos.filter((p) => p.status === "validated");
        if (stageFinaleCollageEl) {
          stageFinaleCollageEl.classList.remove("is-hidden");
          stageFinaleCollageEl.innerHTML = validatedPhotos.length
            ? validatedPhotos
                .map(
                  (p) => `
                  <div class="finale-collage__item">
                    ${
                      p.imageUrl
                        ? `<img src="${p.imageUrl}" alt="${escapeHtml(p.targetCelebrity)} esklusiba" />`
                        : window.renderMockClubPhotoSvg("yatra-flash")
                    }
                  </div>
                `
                )
                .join("")
            : `<div class="photo-empty">Errealizazioak eskuz aktibatutako amaiera</div>`;
        }
      } else {
        if (stageFinaleKickerEl) stageFinaleKickerEl.textContent = "III. EKITALDIA: AMAIERA · FESTA PRIBATUA";
        if (stageFinaleTitleEl) {
          stageFinaleTitleEl.textContent = "OSPESTUEN GARAIPENA: PRENTSA KANPORATUA";
        }
        if (stageFinaleDescEl) {
          stageFinaleDescEl.textContent =
            "Segurtasunak infiltratutako prentsa VIP gunetik kanporatu du. Sebastián Yatrak eta Rosalíak beren intimitatea eta irudia babestu dituzte jaialdian.";
        }
        if (stageFinaleCollageEl) {
          stageFinaleCollageEl.classList.add("is-hidden");
          stageFinaleCollageEl.innerHTML = "";
        }
        if (stagePressStatementEl) stagePressStatementEl.classList.remove("is-hidden");
      }
      return;
    }

    // Joko aktiboa: tabloide azala balioztatutako azken argazkiarekin (edo I. ekitaldiko ongietorria)
    if (stageRootEl) stageRootEl.dataset.finale = "none";
    if (views.pantalla) views.pantalla.dataset.finale = "none";
    if (stagePressStatementEl) stagePressStatementEl.classList.add("is-hidden");
    if (stageTabloidFrameEl) stageTabloidFrameEl.classList.remove("is-hidden");
    if (stageFinaleFrameEl) stageFinaleFrameEl.classList.add("is-hidden");

    const latestPhoto = state.latestValidatedPhotoId
      ? state.photos.find((p) => p.id === state.latestValidatedPhotoId)
      : null;

    const currentPhotoKey = latestPhoto
      ? `${latestPhoto.id}:${latestPhoto.escalationLevel}`
      : `empty:act${sess.currentAct}`;
    if (currentPhotoKey !== lastStagePhotoId) {
      const shouldAnimateFlash = lastStagePhotoId !== "__init__" && Boolean(latestPhoto);
      lastStagePhotoId = currentPhotoKey;

      if (!latestPhoto) {
        if (sess.currentAct === 1) {
          if (tabloidEscalationBadgeEl) tabloidEscalationBadgeEl.textContent = "I. EKITALDIA · ONGIETORRIA";
          if (tabloidPhotoSlotEl && window.renderMockClubPhotoSvg) {
            tabloidPhotoSlotEl.innerHTML = window.renderMockClubPhotoSvg("blurry-extra");
          }
          if (tabloidCaptionEl) {
            tabloidCaptionEl.textContent =
              "I. EKITALDIA: AURREKO GELAK · TALDEEN PRESTAKETA ETA EKIPAMENDUA DOITZEA";
          }
          if (tabloidBreakingPillEl) tabloidBreakingPillEl.textContent = "ONGIETORRIA";
          if (tabloidTargetTagEl) tabloidTargetTagEl.textContent = "HUHEZINEMA";
          if (tabloidHeadlineEl) {
            tabloidHeadlineEl.textContent =
              "«ONGI ETORRI FLASH & FAMA ESPERIENTZIARA: PREST AL ZAUDE ZUZENEKO JOKORAKO?»";
          }
          if (tabloidSubheadEl) {
            tabloidSubheadEl.textContent =
              "Ospetsuek misio sekretuak prestatzen dituzte eta paparazziek kamerak doitzen dituzte. VIP festa hastear dagoenean, flash bakoitzak kontatuko du.";
          }
          if (tabloidTrendEl) tabloidTrendEl.textContent = "#HUHEZINEMAAfterparty";
          if (tabloidAlarmEl) tabloidAlarmEl.textContent = "AURREKO GELAK";
          if (tabloidViralityEl) tabloidViralityEl.textContent = "Ekipamendua prest";
        } else {
          if (tabloidEscalationBadgeEl) tabloidEscalationBadgeEl.textContent = "ZAIN · 0 / 4 ARGAZKI";
          if (tabloidPhotoSlotEl && window.renderMockClubPhotoSvg) {
            tabloidPhotoSlotEl.innerHTML = window.renderMockClubPhotoSvg("blurry-extra");
          }
          if (tabloidCaptionEl) {
            tabloidCaptionEl.textContent =
              "SISTEMA PREST · ERREALIZAZIOAK BALIOZTATUTAKO LEHEN ARGAZKIAREN ZAIN";
          }
          if (tabloidBreakingPillEl) tabloidBreakingPillEl.textContent = "ZUZENEKO SEINALEA";
          if (tabloidTargetTagEl) tabloidTargetTagEl.textContent = "HUHEZINEMA";
          if (tabloidHeadlineEl) {
            tabloidHeadlineEl.textContent =
              "«VIP FESTA HASI BERRI DA: NORK KONTROLATUKO DU GAURKO KONTAKIZUNA?»";
          }
          if (tabloidSubheadEl) {
            tabloidSubheadEl.textContent =
              "Errealizazioak balioztatutako argazki bakoitza berehala proiektatuko da azal honetan, hasierako zurrumurrua mundu mailako esklusiba bihurtu arte.";
          }
          if (tabloidTrendEl) tabloidTrendEl.textContent = "#HUHEZINEMAVIP";
          if (tabloidAlarmEl) tabloidAlarmEl.textContent = "0 / 4 ESKALADA";
          if (tabloidViralityEl) tabloidViralityEl.textContent = "Seinalearen zain";
        }
      } else {
        const lvl = latestPhoto.escalationLevel || 1;
        const hl = latestPhoto.generatedHeadline || {};
        const stageLabels = {
          1: "Hasierako zurrumurrua",
          2: "Esklusiba",
          3: "Azken ordua!",
          4: "Mundu mailako esklusiba!",
        };
        const viralityLabels = {
          1: "18.400 ikustaldi",
          2: "94.800 ikustaldi",
          3: "412.000 ikustaldi",
          4: "2,4 M ikustaldi",
        };

        if (tabloidEscalationBadgeEl) {
          tabloidEscalationBadgeEl.textContent = `${lvl}. argazkia · ${stageLabels[lvl] || "Zuzenean"}`;
        }
        if (tabloidPhotoSlotEl) {
          tabloidPhotoSlotEl.innerHTML = latestPhoto.imageUrl
            ? `<img src="${latestPhoto.imageUrl}" alt="${escapeHtml(latestPhoto.targetCelebrity)} balioztatutako argazkia" class="tabloid-photo-img" />`
            : window.renderMockClubPhotoSvg("yatra-flash");
        }
        if (tabloidCaptionEl) {
          tabloidCaptionEl.textContent = `BALIOZTATUTAKO ARGAZKIA (${latestPhoto.timeDisplay}) · HELBURUA: ${latestPhoto.targetCelebrity.toUpperCase()} · TXALEKO ISLATZAILEA BAIEZTATUTA`;
        }
        if (tabloidBreakingPillEl) tabloidBreakingPillEl.textContent = stageLabels[lvl] || "AZKEN ORDUA!";
        if (tabloidTargetTagEl) tabloidTargetTagEl.textContent = latestPhoto.targetCelebrity.toUpperCase();
        if (tabloidHeadlineEl) tabloidHeadlineEl.textContent = hl.headline || "";
        if (tabloidSubheadEl) tabloidSubheadEl.textContent = hl.subhead || "";
        if (tabloidTrendEl) tabloidTrendEl.textContent = hl.trend || "#FlashEtaFama";
        if (tabloidAlarmEl) tabloidAlarmEl.textContent = `${lvl} / 4 ESKALADA`;
        if (tabloidViralityEl) tabloidViralityEl.textContent = viralityLabels[lvl] || "Birala";

        if (shouldAnimateFlash) {
          triggerTabloidValidationFx();
        }
      }
    }
  }

  /* ------------------------------------------------------------------
     ORQUESTACIÓN DE ESTADO Y CONEXIÓN EN TIEMPO REAL
     ------------------------------------------------------------------ */
  function renderAll(state) {
    if (!state) return;
    if (currentView === "paparazzi") renderPaparazziView(state);
    if (currentView === "realizacion") renderRealizacionView(state);
    if (currentView === "pantalla") renderPantallaView(state);
  }

  const syncClient = SYNC.createSyncClient({
    onState: (state) => {
      renderAll(state);
    },
    onStatus: ({ text, tone }) => {
      if (syncBadge) {
        syncBadge.textContent = text;
        syncBadge.dataset.tone = tone || "online";
      }
      if (landingSyncChip) {
        landingSyncChip.textContent = text;
      }
    },
  });

  /* ------------------------------------------------------------------
     INSTALACIÓN PWA Y SERVICE WORKER (OFFLINE + AÑADIR A PANTALLA DE INICIO)
     ------------------------------------------------------------------ */
  const pwaInstallBar = document.getElementById("pwa-install-bar");
  const pwaInstallBtn = document.getElementById("pwa-install-btn");
  const pwaInstallText = document.getElementById("pwa-install-text");

  if (
    "serviceWorker" in navigator &&
    (window.location.protocol === "http:" || window.location.protocol === "https:")
  ) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  window.addEventListener("beforeinstallprompt", (evt) => {
    evt.preventDefault();
    deferredInstallPrompt = evt;
    if (pwaInstallBar && !isStandalonePwa) {
      pwaInstallBar.classList.remove("is-hidden");
      if (pwaInstallText) {
        pwaInstallText.textContent =
          "Gehitu hasierako pantailara gailu honetan pantaila osoan eta etenik gabe jokatzeko.";
      }
      if (pwaInstallBtn) pwaInstallBtn.classList.remove("is-hidden");
    }
  });

  if (pwaInstallBtn) {
    pwaInstallBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch {}
      deferredInstallPrompt = null;
      if (pwaInstallBar) pwaInstallBar.classList.add("is-hidden");
    });
  }

  const isIosSafari =
    /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIosSafari && !isStandalonePwa && pwaInstallBar) {
    pwaInstallBar.classList.remove("is-hidden");
    if (pwaInstallText) {
      pwaInstallText.textContent =
        "iPhone/iPad gailuan: sakatu Partekatu eta ondoren «Gehitu hasierako pantailara» kamera pantaila osoan irekitzeko.";
    }
    if (pwaInstallBtn) pwaInstallBtn.classList.add("is-hidden");
  }

  const opsQrGridEl = document.getElementById("ops-qr-grid");

  function renderOperatorQrCodes() {
    if (!opsQrGridEl || !window.FLASH_FAMA_QR) return;
    const baseOrigin =
      window.location.protocol === "http:" || window.location.protocol === "https:"
        ? window.location.origin
        : "https://zure-webgunea.netlify.app";

    const roles = [
      {
        title: "1. paparazzia",
        subtitle: "Helburua: Sebastián Yatra",
        url: `${baseOrigin}/?role=p1`,
      },
      {
        title: "2. paparazzia",
        subtitle: "Helburua: Rosalía",
        url: `${baseOrigin}/?role=p2`,
      },
      {
        title: "Ospetsuaren kamera: Sebastián Yatra",
        subtitle: "Zuzeneko kamera pribatua",
        url: `${baseOrigin}/?role=c1`,
      },
      {
        title: "Ospetsuaren kamera: Rosalía",
        subtitle: "Zuzeneko kamera pribatua",
        url: `${baseOrigin}/?role=c2`,
      },
      {
        title: "Aretoko pantaila erraldoia",
        subtitle: "16:9 proiekzioa",
        url: `${baseOrigin}/?role=screen`,
      },
    ];

    opsQrGridEl.innerHTML = roles
      .map(
        (item, idx) => `
        <div class="qr-card">
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.subtitle)}</small>
          <div class="qr-box">
            ${window.FLASH_FAMA_QR.renderQrSvg(item.url, `${item.title} QR kodea`)}
          </div>
          <div class="qr-url" title="${escapeHtml(item.url)}">${escapeHtml(item.url)}</div>
          <button
            type="button"
            class="btn btn--sm btn--ghost btn--full"
            data-copy-qr-url="${escapeHtml(item.url)}"
            data-qr-idx="${idx}"
          >
            Kopiatu esteka
          </button>
        </div>
      `
      )
      .join("");

    opsQrGridEl.querySelectorAll("[data-copy-qr-url]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const url = btn.dataset.copyQrUrl;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(url);
          }
          btn.textContent = "Kopiatuta!";
          setTimeout(() => {
            btn.textContent = "Kopiatu esteka";
          }, 1600);
        } catch {
          btn.textContent = "Kopiatu goiko esteka";
        }
      });
    });
  }

  renderOperatorQrCodes();
  showView(currentView);
  syncClient.start();
})();
