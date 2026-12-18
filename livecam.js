/* ==========================================================================
   ZUZENEKO KAMERAK (WebRTC P2P + BABESKO FRAME MODUA) — FLASH & FAMA
   Errealizazio-panelak bakarrik jasotzen ditu 4 kameren irudi pribatuak.
   ========================================================================== */

(function (global) {
  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

  function postRtc(payload) {
    return fetch("/api/rtc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  }

  function getRtc(channelId) {
    const q = channelId ? `?channelId=${encodeURIComponent(channelId)}` : "";
    return fetch(`/api/rtc${q}`, { cache: "no-store" }).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
    );
  }

  /* ------------------------------------------------------------------
     IGORLEA (MUGIKORRAK -> ERREALIZAZIO-PANELA)
     ------------------------------------------------------------------ */
  function createBroadcaster({ onStatusChange }) {
    let activeChannelId = null;
    let sessionId = null;
    let videoElRef = null;
    let mediaStreamRef = null;
    let audioStream = null;
    let audioSender = null;
    let pc = null;
    let appliedAnswerSession = null;
    let appliedViewerCandidateCount = 0;
    let lastRestartViewerId = null;
    let pendingCandidates = [];
    let iceFlushTimer = null;
    let pollTimer = null;
    let frameTimer = null;
    let fallbackCheckTimer = null;
    let frameCanvas = null;
    let webrtcConnected = false;
    let fallbackActive = false;
    let stopped = true;

    function notify(statusText, isOnline) {
      if (onStatusChange) onStatusChange({ statusText, isOnline });
    }

    function clearTimers() {
      clearTimeout(iceFlushTimer);
      clearInterval(pollTimer);
      clearInterval(frameTimer);
      clearTimeout(fallbackCheckTimer);
      iceFlushTimer = null;
      pollTimer = null;
      frameTimer = null;
      fallbackCheckTimer = null;
    }

    function closePeer() {
      if (pc) {
        try {
          pc.ontrack = null;
          pc.onicecandidate = null;
          pc.onconnectionstatechange = null;
          pc.oniceconnectionstatechange = null;
          pc.close();
        } catch {}
        pc = null;
      }
      audioSender = null;
      appliedAnswerSession = null;
      appliedViewerCandidateCount = 0;
      pendingCandidates = [];
      webrtcConnected = false;
    }

    async function flushIceCandidates() {
      if (stopped || !pendingCandidates.length || !activeChannelId) return;
      const batch = pendingCandidates.splice(0, pendingCandidates.length);
      try {
        await postRtc({
          action: "ice",
          role: "broadcaster",
          channelId: activeChannelId,
          sessionId,
          candidates: batch,
        });
      } catch {}
    }

    function startFrameFallback() {
      if (stopped || fallbackActive || webrtcConnected) return;
      fallbackActive = true;
      notify("Konektatuta (babes-modua)", true);

      if (!frameCanvas) {
        frameCanvas = document.createElement("canvas");
      }

      frameTimer = setInterval(async () => {
        if (stopped || webrtcConnected || !videoElRef || videoElRef.videoWidth <= 0) return;
        try {
          const w = 240;
          const h = 150;
          frameCanvas.width = w;
          frameCanvas.height = h;
          const ctx = frameCanvas.getContext("2d");
          ctx.drawImage(videoElRef, 0, 0, w, h);
          const frameUrl = frameCanvas.toDataURL("image/jpeg", 0.44);
          await postRtc({
            action: "frame",
            channelId: activeChannelId,
            sessionId,
            frameUrl,
          });
          notify("Konektatuta", true);
        } catch {
          notify("Konexiorik gabe", false);
        }
      }, 900);
    }

    function stopFrameFallback() {
      fallbackActive = false;
      clearInterval(frameTimer);
      frameTimer = null;
    }

    async function ensureAudioTrackState(shouldEnable) {
      if (!pc) return;
      if (!shouldEnable) {
        if (audioStream) {
          audioStream.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        return;
      }

      try {
        if (!audioStream && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        if (!audioStream) return;
        const track = audioStream.getAudioTracks()[0];
        if (!track) return;
        track.enabled = true;
        if (!audioSender) {
          audioSender = pc.addTrack(track, mediaStreamRef || audioStream);
          await renegotiateOffer();
        }
      } catch {
        // Mikrofono baimenik ez badago, bideoak jarraitzen du etenik gabe
      }
    }

    async function renegotiateOffer() {
      if (stopped || !pc || !activeChannelId) return;
      try {
        sessionId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        appliedAnswerSession = null;
        appliedViewerCandidateCount = 0;
        pendingCandidates = [];
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await postRtc({
          action: "offer",
          channelId: activeChannelId,
          sessionId,
          offer: { type: offer.type, sdp: offer.sdp },
        });
      } catch {}
    }

    async function startPeerConnection() {
      closePeer();
      if (stopped || !mediaStreamRef) return;

      if (typeof RTCPeerConnection === "undefined") {
        startFrameFallback();
        return;
      }

      sessionId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      pc = new RTCPeerConnection(RTC_CONFIG);

      const videoTrack = mediaStreamRef.getVideoTracks()[0];
      if (videoTrack) {
        const sender = pc.addTrack(videoTrack, mediaStreamRef);
        try {
          const params = sender.getParameters();
          if (!params.encodings || !params.encodings.length) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = 180000;
          params.encodings[0].maxFramerate = 15;
          sender.setParameters(params).catch(() => {});
        } catch {}
      }

      if (audioStream) {
        const audioTrack = audioStream.getAudioTracks()[0];
        if (audioTrack && audioTrack.enabled) {
          audioSender = pc.addTrack(audioTrack, mediaStreamRef);
        }
      }

      pc.onicecandidate = (evt) => {
        if (!evt.candidate || stopped) return;
        pendingCandidates.push(evt.candidate.toJSON ? evt.candidate.toJSON() : evt.candidate);
        clearTimeout(iceFlushTimer);
        iceFlushTimer = setTimeout(flushIceCandidates, 250);
      };

      const handleConnState = () => {
        if (!pc || stopped) return;
        const st = pc.connectionState || pc.iceConnectionState;
        if (st === "connected" || st === "completed") {
          webrtcConnected = true;
          stopFrameFallback();
          clearTimeout(fallbackCheckTimer);
          notify("Konektatuta", true);
        } else if (st === "failed" || st === "disconnected" || st === "closed") {
          webrtcConnected = false;
          startFrameFallback();
        }
      };

      pc.onconnectionstatechange = handleConnState;
      pc.oniceconnectionstatechange = handleConnState;

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await postRtc({
          action: "offer",
          channelId: activeChannelId,
          sessionId,
          offer: { type: offer.type, sdp: offer.sdp },
        });
        notify("Zuzeneko irudia itxaroten...", false);
      } catch {
        startFrameFallback();
      }

      clearTimeout(fallbackCheckTimer);
      fallbackCheckTimer = setTimeout(() => {
        if (!stopped && !webrtcConnected) {
          startFrameFallback();
        }
      }, 6500);
    }

    async function pollSignaling() {
      if (stopped || !activeChannelId) return;
      try {
        const data = await getRtc(activeChannelId);
        const ch = data && data.channel;
        if (!ch || stopped) return;

        if (ch.restartForViewerId && ch.restartForViewerId !== lastRestartViewerId) {
          lastRestartViewerId = ch.restartForViewerId;
          await startPeerConnection();
          return;
        }

        await ensureAudioTrackState(Boolean(ch.audioRequested));

        if (
          pc &&
          ch.answer &&
          ch.answerSessionId === sessionId &&
          appliedAnswerSession !== sessionId
        ) {
          appliedAnswerSession = sessionId;
          await pc.setRemoteDescription(new RTCSessionDescription(ch.answer));
        }

        if (pc && pc.remoteDescription && Array.isArray(ch.viewerCandidates)) {
          while (appliedViewerCandidateCount < ch.viewerCandidates.length) {
            const cand = ch.viewerCandidates[appliedViewerCandidateCount++];
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {}
          }
        }

        await postRtc({
          action: "heartbeat",
          channelId: activeChannelId,
          sessionId,
          mode: webrtcConnected ? "webrtc" : fallbackActive ? "frame" : "webrtc",
        });
      } catch {
        if (!webrtcConnected && !fallbackActive) {
          notify("Konexiorik gabe", false);
        }
      }
    }

    async function start(channelId, stream, videoEl) {
      if (!channelId || !stream) return;
      if (!stopped && activeChannelId === channelId && mediaStreamRef === stream) {
        return;
      }
      await stop(false);
      stopped = false;
      activeChannelId = channelId;
      mediaStreamRef = stream;
      videoElRef = videoEl;

      await startPeerConnection();
      pollTimer = setInterval(pollSignaling, 1400);
    }

    async function stop(notifyServer = true) {
      const prevChannel = activeChannelId;
      const prevSession = sessionId;
      stopped = true;
      clearTimers();
      stopFrameFallback();
      closePeer();
      if (audioStream) {
        audioStream.getTracks().forEach((t) => t.stop());
        audioStream = null;
      }
      activeChannelId = null;
      sessionId = null;
      mediaStreamRef = null;
      videoElRef = null;
      lastRestartViewerId = null;

      if (notifyServer && prevChannel) {
        try {
          await postRtc({ action: "stop", channelId: prevChannel, sessionId: prevSession });
        } catch {}
      }
    }

    return {
      start,
      stop,
      isRunning: () => !stopped,
      getChannelId: () => activeChannelId,
    };
  }

  /* ------------------------------------------------------------------
     JASOTZAILEA (ERREALIZAZIO-PANELA: 2x2 KAMERA-SARETXOA)
     ------------------------------------------------------------------ */
  function createMonitorGrid({ containerEl, collapseBtn }) {
    if (!containerEl) return { start() {}, stop() {} };

    const CHANNELS = [
      { id: "cam_c1", label: "Ospetsuaren kamera: Sebastián Yatra", roleTag: "OSPETSUA" },
      { id: "cam_c2", label: "Ospetsuaren kamera: Rosalía", roleTag: "OSPETSUA" },
      { id: "cam_p1", label: "Paparazzia (Sebastián Yatra)", roleTag: "PAPARAZZIA" },
      { id: "cam_p2", label: "Paparazzia (Rosalía)", roleTag: "PAPARAZZIA" },
    ];

    const viewerId = `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let active = false;
    let collapsed = false;
    let expandedChannelId = null;
    let pollTimer = null;

    const slots = {};

    function renderGridMarkup() {
      containerEl.innerHTML = CHANNELS.map(
        (ch) => `
        <article class="cam-tile" data-cam-tile="${ch.id}" data-cam-status="waiting">
          <div class="cam-tile__head">
            <div>
              <span class="cam-tile__role">${ch.roleTag}</span>
              <h3 class="cam-tile__title">${ch.label}</h3>
            </div>
            <span class="cam-status-pill" data-cam-pill="${ch.id}">
              Zuzeneko irudia itxaroten...
            </span>
          </div>

          <div class="cam-tile__stage">
            <video
              class="cam-tile__video is-hidden"
              data-cam-video="${ch.id}"
              autoplay
              playsinline
              muted
            ></video>
            <img
              class="cam-tile__frame is-hidden"
              data-cam-img="${ch.id}"
              alt="${ch.label}"
            />
            <div class="cam-tile__placeholder" data-cam-empty="${ch.id}">
              <span>Zuzeneko irudia itxaroten...</span>
              <small>Jokalariak mugikorrean «Kamera piztu» sakatzean agertuko da.</small>
            </div>
          </div>

          <div class="cam-tile__controls">
            <button type="button" class="btn btn--sm btn--ghost" data-cam-expand="${ch.id}">
              Handitu
            </button>
            <div class="cam-audio-group">
              <span class="cam-audio-state" data-cam-audio-label="${ch.id}">Soinua isilduta</span>
              <button type="button" class="btn btn--sm btn--ghost" data-cam-audio="${ch.id}">
                Audioa piztu
              </button>
            </div>
          </div>
        </article>
      `
      ).join("");

      CHANNELS.forEach((ch) => {
        slots[ch.id] = {
          id: ch.id,
          tileEl: containerEl.querySelector(`[data-cam-tile="${ch.id}"]`),
          pillEl: containerEl.querySelector(`[data-cam-pill="${ch.id}"]`),
          videoEl: containerEl.querySelector(`[data-cam-video="${ch.id}"]`),
          imgEl: containerEl.querySelector(`[data-cam-img="${ch.id}"]`),
          emptyEl: containerEl.querySelector(`[data-cam-empty="${ch.id}"]`),
          expandBtn: containerEl.querySelector(`[data-cam-expand="${ch.id}"]`),
          audioBtn: containerEl.querySelector(`[data-cam-audio="${ch.id}"]`),
          audioLabelEl: containerEl.querySelector(`[data-cam-audio-label="${ch.id}"]`),
          pc: null,
          sessionId: null,
          audioEnabled: false,
          webrtcConnected: false,
          appliedBroadcasterCandidates: 0,
          pendingViewerCandidates: [],
          iceFlushTimer: null,
          restartSentForSession: null,
        };

        const slot = slots[ch.id];
        if (slot.videoEl) {
          slot.videoEl.muted = true;
          slot.videoEl.playsInline = true;
          slot.videoEl.setAttribute("playsinline", "");
          slot.videoEl.setAttribute("muted", "");
        }

        if (slot.expandBtn) {
          slot.expandBtn.addEventListener("click", () => {
            expandedChannelId = expandedChannelId === ch.id ? null : ch.id;
            CHANNELS.forEach((item) => {
              const s = slots[item.id];
              const isExp = expandedChannelId === item.id;
              if (s.tileEl) s.tileEl.classList.toggle("is-expanded", isExp);
              if (s.expandBtn) s.expandBtn.textContent = isExp ? "Txikitu" : "Handitu";
            });
          });
        }

        if (slot.audioBtn) {
          slot.audioBtn.addEventListener("click", async () => {
            slot.audioEnabled = !slot.audioEnabled;
            if (slot.videoEl) {
              slot.videoEl.muted = !slot.audioEnabled;
              if (slot.audioEnabled) {
                slot.videoEl.play().catch(() => {});
              }
            }
            slot.audioBtn.textContent = slot.audioEnabled ? "Audioa itzali" : "Audioa piztu";
            slot.audioBtn.classList.toggle("is-audio-on", slot.audioEnabled);
            if (slot.audioLabelEl) {
              slot.audioLabelEl.textContent = slot.audioEnabled
                ? "Audioa aktibatuta"
                : "Soinua isilduta";
            }
            try {
              await postRtc({
                action: "audio",
                channelId: ch.id,
                audioRequested: slot.audioEnabled,
              });
            } catch {}
          });
        }
      });
    }

    function closeSlotPeer(slot) {
      clearTimeout(slot.iceFlushTimer);
      if (slot.pc) {
        try {
          slot.pc.ontrack = null;
          slot.pc.onicecandidate = null;
          slot.pc.onconnectionstatechange = null;
          slot.pc.oniceconnectionstatechange = null;
          slot.pc.close();
        } catch {}
        slot.pc = null;
      }
      if (slot.videoEl) {
        slot.videoEl.srcObject = null;
      }
      slot.webrtcConnected = false;
      slot.appliedBroadcasterCandidates = 0;
      slot.pendingViewerCandidates = [];
    }

    async function flushViewerCandidates(slot) {
      if (!slot.pendingViewerCandidates.length || !slot.sessionId) return;
      const batch = slot.pendingViewerCandidates.splice(0, slot.pendingViewerCandidates.length);
      try {
        await postRtc({
          action: "ice",
          role: "viewer",
          channelId: slot.id,
          sessionId: slot.sessionId,
          candidates: batch,
        });
      } catch {}
    }

    async function connectSlotOffer(slot, ch) {
      closeSlotPeer(slot);
      slot.sessionId = ch.sessionId;
      if (typeof RTCPeerConnection === "undefined") return;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      slot.pc = pc;

      pc.ontrack = (evt) => {
        if (!slot.videoEl) return;
        const stream = evt.streams && evt.streams[0];
        if (stream) {
          slot.videoEl.srcObject = stream;
          slot.videoEl.muted = !slot.audioEnabled;
          slot.videoEl.play().catch(() => {});
          slot.webrtcConnected = true;
          updateSlotVisuals(slot, ch, Date.now());
        }
      };

      pc.onicecandidate = (evt) => {
        if (!evt.candidate) return;
        slot.pendingViewerCandidates.push(
          evt.candidate.toJSON ? evt.candidate.toJSON() : evt.candidate
        );
        clearTimeout(slot.iceFlushTimer);
        slot.iceFlushTimer = setTimeout(() => flushViewerCandidates(slot), 250);
      };

      const onConnChange = () => {
        if (!slot.pc) return;
        const st = slot.pc.connectionState || slot.pc.iceConnectionState;
        slot.webrtcConnected = st === "connected" || st === "completed";
      };
      pc.onconnectionstatechange = onConnChange;
      pc.oniceconnectionstatechange = onConnChange;

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(ch.offer));
        if (Array.isArray(ch.broadcasterCandidates)) {
          while (slot.appliedBroadcasterCandidates < ch.broadcasterCandidates.length) {
            const cand = ch.broadcasterCandidates[slot.appliedBroadcasterCandidates++];
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {}
          }
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await postRtc({
          action: "answer",
          channelId: slot.id,
          sessionId: ch.sessionId,
          viewerId,
          answer: { type: answer.type, sdp: answer.sdp },
        });
      } catch {}
    }

    function updateSlotVisuals(slot, ch, serverNow) {
      const seenAt = Number(ch.broadcasterSeenAt || 0);
      const ageMs = seenAt ? Math.max(0, serverNow - seenAt) : Infinity;
      const isFresh = ageMs <= 8000;
      const hasVideoStream = Boolean(slot.videoEl && slot.videoEl.srcObject && slot.webrtcConnected);
      const hasFrame = Boolean(ch.frameUrl && ch.mode === "frame" && isFresh);

      let statusKey = "waiting";
      let statusLabel = "Zuzeneko irudia itxaroten...";

      if (hasVideoStream || (isFresh && ch.sessionId && hasFrame)) {
        statusKey = "online";
        statusLabel = "Konektatuta";
      } else if (seenAt > 0 && !isFresh) {
        statusKey = "offline";
        statusLabel = "Konexiorik gabe";
      } else if (ch.sessionId && isFresh) {
        statusKey = "waiting";
        statusLabel = "Zuzeneko irudia itxaroten...";
      }

      if (slot.tileEl) slot.tileEl.dataset.camStatus = statusKey;
      if (slot.pillEl) slot.pillEl.textContent = statusLabel;

      if (hasVideoStream) {
        if (slot.videoEl) slot.videoEl.classList.remove("is-hidden");
        if (slot.imgEl) slot.imgEl.classList.add("is-hidden");
        if (slot.emptyEl) slot.emptyEl.classList.add("is-hidden");
      } else if (hasFrame && slot.imgEl) {
        slot.imgEl.src = ch.frameUrl;
        slot.imgEl.classList.remove("is-hidden");
        if (slot.videoEl) slot.videoEl.classList.add("is-hidden");
        if (slot.emptyEl) slot.emptyEl.classList.add("is-hidden");
      } else {
        if (slot.videoEl) slot.videoEl.classList.add("is-hidden");
        if (slot.imgEl) slot.imgEl.classList.add("is-hidden");
        if (slot.emptyEl) {
          slot.emptyEl.classList.remove("is-hidden");
          const span = slot.emptyEl.querySelector("span");
          if (span) span.textContent = statusLabel;
        }
      }
    }

    async function pollAllChannels() {
      if (!active || collapsed) return;
      try {
        const data = await getRtc();
        const channels = (data && data.channels) || {};
        const serverNow = data.serverNow || Date.now();

        for (const meta of CHANNELS) {
          const slot = slots[meta.id];
          const ch = channels[meta.id];
          if (!slot || !ch) continue;

          if (!ch.sessionId) {
            if (slot.pc) closeSlotPeer(slot);
            slot.sessionId = null;
            updateSlotVisuals(slot, ch, serverNow);
            continue;
          }

          const isFresh = ch.broadcasterSeenAt && serverNow - ch.broadcasterSeenAt <= 12000;

          // Operadoreak orria berriro kargatu badu, eskatu eskaintza berria mugikorrari
          if (
            ch.offer &&
            ch.answerSessionId === ch.sessionId &&
            ch.viewerId !== viewerId &&
            slot.sessionId !== ch.sessionId &&
            isFresh &&
            slot.restartSentForSession !== ch.sessionId
          ) {
            slot.restartSentForSession = ch.sessionId;
            postRtc({ action: "request_restart", channelId: meta.id, viewerId }).catch(() => {});
          } else if (ch.offer && !ch.answer && slot.sessionId !== ch.sessionId && isFresh) {
            await connectSlotOffer(slot, ch);
          }

          if (slot.pc && Array.isArray(ch.broadcasterCandidates)) {
            while (slot.appliedBroadcasterCandidates < ch.broadcasterCandidates.length) {
              const cand = ch.broadcasterCandidates[slot.appliedBroadcasterCandidates++];
              try {
                await slot.pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            }
          }

          updateSlotVisuals(slot, ch, serverNow);
        }
      } catch {
        CHANNELS.forEach((meta) => {
          const slot = slots[meta.id];
          if (slot && slot.pillEl && !slot.webrtcConnected) {
            slot.pillEl.textContent = "Konexiorik gabe";
            if (slot.tileEl) slot.tileEl.dataset.camStatus = "offline";
          }
        });
      }
    }

    if (collapseBtn) {
      collapseBtn.addEventListener("click", () => {
        collapsed = !collapsed;
        containerEl.classList.toggle("is-hidden", collapsed);
        collapseBtn.textContent = collapsed ? "Erakutsi kamerak" : "Ezkutatu kamerak";
        if (!collapsed && active) {
          pollAllChannels();
        }
      });
    }

    renderGridMarkup();

    function start() {
      if (active) return;
      active = true;
      pollAllChannels();
      pollTimer = setInterval(pollAllChannels, 1500);
    }

    function stop() {
      active = false;
      clearInterval(pollTimer);
      pollTimer = null;
      CHANNELS.forEach((meta) => {
        if (slots[meta.id]) closeSlotPeer(slots[meta.id]);
      });
    }

    return { start, stop };
  }

  global.FLASH_FAMA_LIVECAM = {
    createBroadcaster,
    createMonitorGrid,
  };
})(window);
