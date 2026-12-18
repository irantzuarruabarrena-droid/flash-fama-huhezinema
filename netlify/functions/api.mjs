import { getStore } from "@netlify/blobs";

const ACT_DURATIONS = {
  1: 6 * 60,
  2: 20 * 60,
  3: 4 * 60,
};

const ACT_LABELS = {
  1: "I. ekitaldia: Aurreko gelak",
  2: "II. ekitaldia: VIP festa",
  3: "III. ekitaldia: Amaiera",
};

const HEADLINE_TEMPLATES = {
  "Sebastián Yatra": {
    1: {
      headline:
        "«ZER DAGO VIP GUNEAN? SEBASTIÁN YATRA JARRERA EZKUTUAN HARRAPATU DUTE»",
      subhead:
        "Lehen flash distira HUHEZINEMAko VIP festan. Topaketa sekretu bati buruzko lehen zurrumurruak berehala zabaldu dira aretoan.",
      trend: "#YatraZurrumurrua",
    },
    2: {
      headline:
        "«TOPAKETA SEKRETUA? YATRAK IKUSTEA NAHI EZ ZUEN IRUDIA ZABALDU DA!»",
      subhead:
        "Algoritmoak testuingurutik kanpoko gaueko irudia biderkatu du. Sare sozialetan Aitanari buruzko susmoak sutan daude.",
      trend: "#YatraVIP",
    },
    3: {
      headline:
        "«AZKEN ORDUA! HIRUGARREN ARGAZKI HONEK ERABAT INGURATZEN DU SEBASTIÁN YATRA»",
      subhead:
        "Kontrastatu gabeko irudien jarioak joerak leherrarazi ditu segundotan. Presio mediatikoa puntu kritikoan dago.",
      trend: "#YatraEskandalua",
    },
    4: {
      headline:
        "«MUNDU MAILAKO ESKLUSIBA! HUHEZINEMA AFTERPARTYKO SEKRETUA AGERIAN!»",
      subhead:
        "Lau argazki balioztatuta. Sistemak gaueko zati solteak mundu mailako azal geldiezin bihurtu ditu azalpenik iritsi aurretik.",
      trend: "#FlashEtaFamaMunduan",
    },
  },
  Rosalía: {
    1: {
      headline:
        "«ARAZO TEKNIKOA ALA PLAYBACKA? ROSALÍAREN LEHEN IRUDIAK ZONALDE PRIBATUAN»",
      subhead:
        "HUHEZINEMAko atzekaldeko flash iheskor batek gaueko emanaldiari buruzko lehen esamesak piztu ditu.",
      trend: "#RosalíaZuzenean",
    },
    2: {
      headline:
        "«ESKLUSIBA! MUGIMENDU SUSMAGARRIAK ROSALÍAREN ATZEKALDEKO GUNEAN»",
      subhead:
        "Infiltratutako prentsak testuingurutik ateratako argazkia zabaldu du, mikrofonoari buruzko zurrumurruak handitzen diren bitartean.",
      trend: "#RosalíaVIP",
    },
    3: {
      headline:
        "«AZKEN ORDUA! ROSALÍAREN BERTSIO OFIZIALA DARDARATZEN DUEN FLASHA!»",
      subhead:
        "Tabloide digitalek egiaztatu gabeko zantzuak gurutzatzen dituzte. Leherketa mediatikotik argazki bakarrera.",
      trend: "#HUHEZINEMAEskandalua",
    },
    4: {
      headline:
        "«MUNDU MAILAKO ESKLUSIBA! HUHEZINEMAKO ESKANDALUA EZTANDA EGIN DU!»",
      subhead:
        "Lau inpaktu baieztatuta. Makineria sentsazionalistak aretoko pantailaren kontrol osoa hartu du.",
      trend: "#RosalíaEsklusiba",
    },
  },
};

function createInitialState(now = Date.now()) {
  return {
    version: 1,
    updatedAt: now,
    session: {
      currentAct: 2,
      actLabel: ACT_LABELS[2],
      timerSeconds: ACT_DURATIONS[2],
      timerRunning: false,
      lastTickAt: null,
      timeExpired: false,
      controlsLocked: false,
      winner: null,
      winReason: "",
      famososScore: 0,
      paparazzisScore: 0,
    },
    celebrities: {
      yatra: {
        id: "yatra",
        name: "Sebastián Yatra",
        rumor: "Aitanarekin maitasun sekretuaren zurrumurrua",
        lives: 4,
        maxLives: 4,
        missions: [
          {
            id: "y1",
            title: "1. misioa - Topaketa diskretua",
            detail: "Aitanaren panpina lekuz aldatu",
            completed: false,
          },
          {
            id: "y2",
            title: "2. misioa - Kode ezkutua",
            detail: "Kutxaren kodea aurkitu",
            completed: false,
          },
          {
            id: "y3",
            title: "3. misioa - Argazkia berreskuratu",
            detail: "Argazki konprometitua atera eta gorde",
            completed: false,
          },
          {
            id: "y4",
            title: "4. misioa - Mezu sekretua",
            detail: "Ohar konprometitua aurkitu eta kendu",
            completed: false,
          },
        ],
      },
      rosalia: {
        id: "rosalia",
        name: "Rosalía",
        rumor: "Zuzeneko playbackaren zurrumurrua",
        lives: 4,
        maxLives: 4,
        missions: [
          {
            id: "r1",
            title: "1. misioa - Pendrivea berreskuratu",
            detail: "Pendrivea aurkitu eta gorde",
            completed: false,
          },
          {
            id: "r2",
            title: "2. misioa - Txosten konfidentziala",
            detail: "Ahots-txostena aurkitu eta ezkutatu",
            completed: false,
          },
          {
            id: "r3",
            title: "3. misioa - Mikrofonoa aldatu",
            detail: "Benetako mikrofonoa playbackekoarekin ordezkatu",
            completed: false,
          },
          {
            id: "r4",
            title: "4. misioa - Probak seguru entregatu",
            detail: "Pendrivea entrega-puntura eraman",
            completed: false,
          },
        ],
      },
    },
    paparazzis: {
      paparazzi_yatra: {
        id: "paparazzi_yatra",
        label: "1. paparazzia",
        targetCelebrity: "Sebastián Yatra",
        targetKey: "yatra",
        maxShots: 20,
        shotsRemaining: 20,
        burstSize: 2,
        burstCount: 0,
        cooldownUntil: null,
        penaltyUntil: null,
      },
      paparazzi_rosalia: {
        id: "paparazzi_rosalia",
        label: "2. paparazzia",
        targetCelebrity: "Rosalía",
        targetKey: "rosalia",
        maxShots: 20,
        shotsRemaining: 20,
        burstSize: 2,
        burstCount: 0,
        cooldownUntil: null,
        penaltyUntil: null,
      },
    },
    photos: [],
    latestValidatedPhotoId: null,
  };
}

function generateHeadline(targetCelebrity, escalationLevel) {
  const level = Math.max(1, Math.min(4, Number(escalationLevel) || 1));
  const celebPack =
    HEADLINE_TEMPLATES[targetCelebrity] || HEADLINE_TEMPLATES["Sebastián Yatra"];
  return celebPack[level];
}

function recalcFamososScore(state) {
  let completed = 0;
  for (const celeb of Object.values(state.celebrities)) {
    for (const m of celeb.missions) {
      if (m.completed) completed += 1;
    }
  }
  state.session.famososScore = Math.min(4, completed);
}

function checkWinConditions(state) {
  if (state.session.winner) return;

  if (state.session.paparazzisScore >= 4) {
    state.session.winner = "paparazzis";
    state.session.winReason =
      "Paparazziek 4 argazki balioztatu dituzte azalean.";
    state.session.currentAct = 3;
    state.session.actLabel = ACT_LABELS[3];
    state.session.timerRunning = false;
    state.session.lastTickAt = null;
    state.session.controlsLocked = true;
    return;
  }

  if (state.session.famososScore >= 4) {
    state.session.winner = "famosos";
    state.session.winReason =
      "Ospetsuek 4 misio osatu dituzte agerian geratu aurretik.";
    state.session.currentAct = 3;
    state.session.actLabel = ACT_LABELS[3];
    state.session.timerRunning = false;
    state.session.lastTickAt = null;
    state.session.controlsLocked = true;
  }
}

function tickState(state, nowMs = Date.now()) {
  let changed = false;

  for (const p of Object.values(state.paparazzis)) {
    if (p.cooldownUntil && nowMs >= p.cooldownUntil) {
      p.cooldownUntil = null;
      p.burstCount = 0;
      changed = true;
    }
    if (p.penaltyUntil && nowMs >= p.penaltyUntil) {
      p.penaltyUntil = null;
      changed = true;
    }
  }

  if (state.session.timerRunning && state.session.lastTickAt) {
    const elapsedSec = Math.floor((nowMs - state.session.lastTickAt) / 1000);
    if (elapsedSec >= 1) {
      const nextRemaining = Math.max(0, state.session.timerSeconds - elapsedSec);
      state.session.timerSeconds = nextRemaining;
      state.session.lastTickAt += elapsedSec * 1000;
      changed = true;

      if (nextRemaining === 0) {
        state.session.timerRunning = false;
        state.session.timeExpired = true;
        state.session.controlsLocked = true;
        state.session.currentAct = 3;
        state.session.actLabel = ACT_LABELS[3];
      }
    }
  }

  if (changed) {
    state.updatedAt = nowMs;
    state.version += 1;
  }
  return changed;
}

function applyAction(prevState, action, nowMs = Date.now()) {
  const state = structuredClone(prevState);
  tickState(state, nowMs);

  const type = action && action.type;
  if (!type) return { state, mutated: false };

  let mutated = false;

  switch (type) {
    case "SET_ACT": {
      const act = Number(action.act);
      if (!ACT_DURATIONS[act]) break;
      state.session.currentAct = act;
      state.session.actLabel = ACT_LABELS[act];
      state.session.timerRunning = false;
      state.session.lastTickAt = null;
      state.session.timerSeconds = ACT_DURATIONS[act];
      state.session.timeExpired = false;
      if (act !== 3 && !state.session.winner) {
        state.session.controlsLocked = false;
      }
      mutated = true;
      break;
    }

    case "TIMER_START": {
      if (state.session.controlsLocked || state.session.timerSeconds <= 0) break;
      state.session.timerRunning = true;
      state.session.lastTickAt = nowMs;
      mutated = true;
      break;
    }

    case "TIMER_PAUSE": {
      state.session.timerRunning = false;
      state.session.lastTickAt = null;
      mutated = true;
      break;
    }

    case "TIMER_RESET": {
      const act = state.session.currentAct || 2;
      state.session.timerRunning = false;
      state.session.lastTickAt = null;
      state.session.timerSeconds = ACT_DURATIONS[act] || ACT_DURATIONS[2];
      state.session.timeExpired = false;
      if (!state.session.winner) {
        state.session.controlsLocked = false;
      }
      mutated = true;
      break;
    }

    case "SUBMIT_PHOTO": {
      if (state.session.controlsLocked) break;
      const pId = action.paparazziId;
      const papa = state.paparazzis[pId];
      if (!papa) break;

      const photoId =
        action.photoId || `foto-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;

      if (state.photos.some((item) => item.id === photoId)) break;

      const shotTime =
        action.clientShotAt && action.clientShotAt > 0 && action.clientShotAt <= nowMs + 5000
          ? Number(action.clientShotAt)
          : nowMs;

      if (papa.cooldownUntil && shotTime >= papa.cooldownUntil) {
        papa.cooldownUntil = null;
        papa.burstCount = 0;
      }

      if (papa.shotsRemaining <= 0) break;
      if (papa.cooldownUntil && shotTime < papa.cooldownUntil) break;
      if (papa.penaltyUntil && shotTime < papa.penaltyUntil) break;

      papa.shotsRemaining -= 1;
      papa.burstCount += 1;

      if (papa.burstCount >= papa.burstSize && papa.shotsRemaining > 0) {
        papa.cooldownUntil = shotTime + 30 * 1000;
      }

      const shotNumber = papa.maxShots - papa.shotsRemaining;

      state.photos.unshift({
        id: photoId,
        paparazziId: pId,
        paparazziLabel: papa.label,
        targetCelebrity: papa.targetCelebrity,
        targetKey: papa.targetKey,
        shotNumber,
        burstSlot: papa.burstCount,
        imageUrl: action.imageUrl || "",
        timestamp: action.timestamp || new Date(shotTime).toISOString(),
        timeDisplay:
          action.timeDisplay ||
          new Date(shotTime).toLocaleTimeString("eu", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        status: "pending",
        escalationLevel: null,
        generatedHeadline: null,
      });
      mutated = true;
      break;
    }

    case "REVIEW_PHOTO": {
      if (state.session.controlsLocked) break;
      const photo = state.photos.find((item) => item.id === action.photoId);
      if (!photo || photo.status !== "pending") break;

      if (action.decision === "discarded") {
        photo.status = "discarded";
        mutated = true;
        break;
      }

      if (action.decision === "validated") {
        photo.status = "validated";
        state.session.paparazzisScore = Math.min(4, state.session.paparazzisScore + 1);
        const level = state.session.paparazzisScore;
        photo.escalationLevel = level;
        photo.generatedHeadline = generateHeadline(photo.targetCelebrity, level);
        state.latestValidatedPhotoId = photo.id;

        const celeb = state.celebrities[photo.targetKey];
        if (celeb && celeb.lives > 0) {
          celeb.lives -= 1;
        }
        checkWinConditions(state);
        mutated = true;
      }
      break;
    }

    case "TOGGLE_MISSION": {
      if (state.session.controlsLocked) break;
      const celeb = state.celebrities[action.celebrityKey];
      if (!celeb) break;
      const mission = celeb.missions.find((m) => m.id === action.missionId);
      if (!mission) break;

      mission.completed =
        typeof action.completed === "boolean" ? action.completed : !mission.completed;
      recalcFamososScore(state);
      checkWinConditions(state);
      mutated = true;
      break;
    }

    case "PENALIZE_PAPARAZZI": {
      if (state.session.controlsLocked) break;
      const papa = state.paparazzis[action.paparazziId];
      if (!papa) break;
      papa.penaltyUntil = nowMs + 60 * 1000;
      mutated = true;
      break;
    }

    case "DECLARE_WINNER": {
      if (action.winner !== "paparazzis" && action.winner !== "famosos") break;
      state.session.winner = action.winner;
      state.session.winReason =
        action.reason ||
        (action.winner === "paparazzis"
          ? "Errealizazioaren erabakia: paparazzien garaipena."
          : "Errealizazioaren erabakia: ospetsuen garaipena.");
      state.session.currentAct = 3;
      state.session.actLabel = ACT_LABELS[3];
      state.session.timerRunning = false;
      state.session.lastTickAt = null;
      state.session.controlsLocked = true;
      mutated = true;
      break;
    }

    case "NEW_MATCH": {
      const fresh = createInitialState(nowMs);
      fresh.version = state.version + 1;
      return { state: fresh, mutated: true };
    }

    default:
      break;
  }

  if (mutated) {
    state.updatedAt = nowMs;
    state.version += 1;
  }
  return { state, mutated };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

const RTC_CHANNELS = ["cam_c1", "cam_c2", "cam_p1", "cam_p2"];

function createEmptyRtcChannel(channelId) {
  return {
    channelId,
    sessionId: null,
    offer: null,
    broadcasterCandidates: [],
    answer: null,
    answerSessionId: null,
    viewerId: null,
    viewerCandidates: [],
    restartForViewerId: null,
    audioRequested: false,
    mode: "idle",
    frameUrl: "",
    frameSeq: 0,
    broadcasterSeenAt: null,
    viewerSeenAt: null,
  };
}

function applyRtcPayload(channel, body, nowMs) {
  const act = body && body.action;
  if (!act) return false;

  switch (act) {
    case "offer": {
      channel.sessionId = String(body.sessionId || `s-${nowMs}`);
      channel.offer = body.offer || null;
      channel.broadcasterCandidates = Array.isArray(body.candidates) ? body.candidates : [];
      channel.answer = null;
      channel.answerSessionId = null;
      channel.viewerCandidates = [];
      channel.mode = "webrtc";
      channel.broadcasterSeenAt = nowMs;
      return true;
    }
    case "answer": {
      if (!channel.sessionId || (body.sessionId && body.sessionId !== channel.sessionId)) {
        return false;
      }
      channel.answer = body.answer || null;
      channel.answerSessionId = channel.sessionId;
      channel.viewerId = body.viewerId || channel.viewerId;
      channel.viewerSeenAt = nowMs;
      return true;
    }
    case "ice": {
      const list = Array.isArray(body.candidates)
        ? body.candidates
        : body.candidate
        ? [body.candidate]
        : [];
      if (!list.length) return false;
      if (body.role === "broadcaster") {
        if (body.sessionId && channel.sessionId && body.sessionId !== channel.sessionId) {
          return false;
        }
        channel.broadcasterCandidates = channel.broadcasterCandidates.concat(list).slice(-40);
        channel.broadcasterSeenAt = nowMs;
        return true;
      }
      if (body.role === "viewer") {
        if (body.sessionId && channel.sessionId && body.sessionId !== channel.sessionId) {
          return false;
        }
        channel.viewerCandidates = channel.viewerCandidates.concat(list).slice(-40);
        channel.viewerSeenAt = nowMs;
        return true;
      }
      return false;
    }
    case "frame": {
      if (body.sessionId && channel.sessionId && body.sessionId !== channel.sessionId) {
        return false;
      }
      if (body.sessionId && !channel.sessionId) {
        channel.sessionId = String(body.sessionId);
      }
      channel.mode = "frame";
      channel.frameUrl = String(body.frameUrl || "");
      channel.frameSeq = Number(channel.frameSeq || 0) + 1;
      channel.broadcasterSeenAt = nowMs;
      return true;
    }
    case "heartbeat": {
      if (body.sessionId && channel.sessionId && body.sessionId !== channel.sessionId) {
        return false;
      }
      channel.broadcasterSeenAt = nowMs;
      if (body.mode) channel.mode = String(body.mode);
      return true;
    }
    case "audio": {
      channel.audioRequested = Boolean(body.audioRequested);
      channel.viewerSeenAt = nowMs;
      return true;
    }
    case "request_restart": {
      channel.restartForViewerId = String(body.viewerId || `v-${nowMs}`);
      channel.viewerSeenAt = nowMs;
      return true;
    }
    case "stop": {
      if (body.sessionId && channel.sessionId && body.sessionId !== channel.sessionId) {
        return false;
      }
      channel.sessionId = null;
      channel.offer = null;
      channel.answer = null;
      channel.answerSessionId = null;
      channel.broadcasterCandidates = [];
      channel.viewerCandidates = [];
      channel.frameUrl = "";
      channel.mode = "idle";
      channel.broadcasterSeenAt = 0;
      return true;
    }
    default:
      return false;
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  const url = new URL(req.url);
  const store = getStore({ name: "flash-fama-session", consistency: "strong" });
  const now = Date.now();

  if (url.pathname.endsWith("/rtc")) {
    if (req.method === "GET") {
      const channelId = url.searchParams.get("channelId");
      if (channelId && RTC_CHANNELS.includes(channelId)) {
        const ch =
          (await store.get(`rtc_${channelId}`, { type: "json", consistency: "strong" })) ||
          createEmptyRtcChannel(channelId);
        return jsonResponse({ channel: ch, serverNow: now });
      }
      const channels = {};
      await Promise.all(
        RTC_CHANNELS.map(async (id) => {
          channels[id] =
            (await store.get(`rtc_${id}`, { type: "json", consistency: "strong" })) ||
            createEmptyRtcChannel(id);
        })
      );
      return jsonResponse({ channels, serverNow: now });
    }

    if (req.method === "POST") {
      let body = null;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ ok: false, error: "JSON baliogabea" }, 400);
      }

      const channelId = body && body.channelId;
      if (!channelId || !RTC_CHANNELS.includes(channelId)) {
        return jsonResponse({ ok: false, error: "Kanal baliogabea" }, 400);
      }

      const blobKey = `rtc_${channelId}`;
      for (let attempt = 0; attempt < 3; attempt++) {
        const entry = await store.getWithMetadata(blobKey, {
          type: "json",
          consistency: "strong",
        });
        const existingEtag = entry ? entry.etag : null;
        const ch = entry && entry.data ? entry.data : createEmptyRtcChannel(channelId);
        const changed = applyRtcPayload(ch, body, Date.now());
        if (!changed) {
          return jsonResponse({ ok: true, changed: false, channel: ch, serverNow: Date.now() });
        }
        const writeOpts = existingEtag
          ? { onlyIfMatch: existingEtag }
          : { onlyIfNew: true };
        const writeRes = await store.setJSON(blobKey, ch, writeOpts);
        if (writeRes && writeRes.modified) {
          return jsonResponse({ ok: true, changed: true, channel: ch, serverNow: Date.now() });
        }
      }

      const latest =
        (await store.get(blobKey, { type: "json", consistency: "strong" })) ||
        createEmptyRtcChannel(channelId);
      const changed = applyRtcPayload(latest, body, Date.now());
      if (changed) await store.setJSON(blobKey, latest);
      return jsonResponse({ ok: true, changed, channel: latest, serverNow: Date.now() });
    }
  }

  if (req.method === "GET" && url.pathname.endsWith("/state")) {
    const entry = await store.getWithMetadata("state", {
      type: "json",
      consistency: "strong",
    });
    let state = entry && entry.data ? entry.data : null;
    let needsSave = false;
    if (!state || !state.session || !state.paparazzis) {
      state = createInitialState(now);
      needsSave = true;
    }
    if (tickState(state, now) || needsSave) {
      await store.setJSON("state", state);
    }
    return jsonResponse(state);
  }

  if (req.method === "POST" && url.pathname.endsWith("/action")) {
    let action = null;
    try {
      action = await req.json();
    } catch {
      return jsonResponse({ ok: false, error: "JSON baliogabea" }, 400);
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const entry = await store.getWithMetadata("state", {
        type: "json",
        consistency: "strong",
      });
      const existingEtag = entry ? entry.etag : null;
      let state = entry && entry.data ? entry.data : null;
      let needsSave = false;
      if (!state || !state.session || !state.paparazzis) {
        state = createInitialState(now);
        needsSave = true;
      }

      const result = applyAction(state, action, Date.now());
      if (!result.mutated && !needsSave) {
        return jsonResponse({ ok: true, mutated: false, state: result.state });
      }

      const writeOpts = existingEtag
        ? { onlyIfMatch: existingEtag }
        : { onlyIfNew: true };
      const writeRes = await store.setJSON("state", result.state, writeOpts);
      if (writeRes && writeRes.modified) {
        return jsonResponse({ ok: true, mutated: result.mutated, state: result.state });
      }
    }

    // Fallback final write if contention persisted after 3 attempts
    const latest = (await store.get("state", { type: "json", consistency: "strong" })) || createInitialState(Date.now());
    const finalResult = applyAction(latest, action, Date.now());
    await store.setJSON("state", finalResult.state);
    return jsonResponse({ ok: true, mutated: finalResult.mutated, state: finalResult.state });
  }

  return jsonResponse({ ok: false, error: "Ez da aurkitu" }, 404);
};

export const config = {
  path: "/api/*",
};
