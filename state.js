/* ==========================================================================
   DATU-EREDUA ETA EGOERA-MOTORRA — FLASH & FAMA: HUHEZINEMA AFTERPARTY
   Modu lokalean/fallbackean partekatua eta server.ps1-rekin 1:1 lerrokatua
   ========================================================================== */

(function (global) {
  const ACT_DURATIONS = {
    1: 6 * 60, // I. ekitaldia: Aurreko gelak (6 min)
    2: 20 * 60, // II. ekitaldia: VIP festa (20 min)
    3: 4 * 60, // III. ekitaldia: Amaiera (4 min)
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

  function createInitialState() {
    return {
      version: 1,
      updatedAt: Date.now(),
      session: {
        currentAct: 2,
        actLabel: ACT_LABELS[2],
        timerSeconds: ACT_DURATIONS[2], // 20:00 lehenetsita II. ekitaldian
        timerRunning: false,
        lastTickAt: null,
        timeExpired: false,
        controlsLocked: false,
        winner: null, // null | "paparazzis" | "famosos"
        winReason: "",
        famososScore: 0, // 0..4
        paparazzisScore: 0, // 0..4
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
          shotsRemaining: 20, // Partidan zehar ez da inoiz berrezartzen
          burstSize: 2,
          burstCount: 0,
          cooldownUntil: null, // Epoch ms (30s)
          penaltyUntil: null, // Epoch ms (60s)
        },
        paparazzi_rosalia: {
          id: "paparazzi_rosalia",
          label: "2. paparazzia",
          targetCelebrity: "Rosalía",
          targetKey: "rosalia",
          maxShots: 20,
          shotsRemaining: 20, // Partidan zehar ez da inoiz berrezartzen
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
    Object.values(state.celebrities).forEach((celeb) => {
      celeb.missions.forEach((m) => {
        if (m.completed) completed += 1;
      });
    });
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
      state.session.controlsLocked = true;
    }
  }

  function tickState(state, nowMs) {
    const now = nowMs || Date.now();
    let changed = false;

    Object.values(state.paparazzis).forEach((p) => {
      if (p.cooldownUntil && now >= p.cooldownUntil) {
        p.cooldownUntil = null;
        p.burstCount = 0;
        changed = true;
      }
      if (p.penaltyUntil && now >= p.penaltyUntil) {
        p.penaltyUntil = null;
        changed = true;
      }
    });

    if (state.session.timerRunning && state.session.lastTickAt) {
      const elapsedSec = Math.floor((now - state.session.lastTickAt) / 1000);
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
      state.updatedAt = now;
      state.version += 1;
    }
    return changed;
  }

  function applyAction(prevState, action, nowMs) {
    const now = nowMs || Date.now();
    const state = JSON.parse(JSON.stringify(prevState));
    tickState(state, now);

    const type = action && action.type;
    if (!type) return state;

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
        break;
      }

      case "TIMER_START": {
        if (state.session.controlsLocked || state.session.timerSeconds <= 0) break;
        state.session.timerRunning = true;
        state.session.lastTickAt = now;
        break;
      }

      case "TIMER_PAUSE": {
        state.session.timerRunning = false;
        state.session.lastTickAt = null;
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
        break;
      }

      case "SUBMIT_PHOTO": {
        if (state.session.controlsLocked) break;
        const pId = action.paparazziId;
        const papa = state.paparazzis[pId];
        if (!papa) break;

        const photoId =
          action.photoId || `foto-${now}-${Math.random().toString(36).slice(2, 7)}`;

        if (state.photos.some((item) => item.id === photoId)) break;

        const shotTime =
          action.clientShotAt && action.clientShotAt > 0 && action.clientShotAt <= now + 5000
            ? Number(action.clientShotAt)
            : now;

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
        break;
      }

      case "REVIEW_PHOTO": {
        if (state.session.controlsLocked) break;
        const photo = state.photos.find((item) => item.id === action.photoId);
        if (!photo || photo.status !== "pending") break;

        if (action.decision === "discarded") {
          photo.status = "discarded";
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
        break;
      }

      case "PENALIZE_PAPARAZZI": {
        if (state.session.controlsLocked) break;
        const papa = state.paparazzis[action.paparazziId];
        if (!papa) break;
        papa.penaltyUntil = now + 60 * 1000;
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
        break;
      }

      case "NEW_MATCH": {
        const fresh = createInitialState();
        fresh.version = state.version + 1;
        fresh.updatedAt = now;
        return fresh;
      }

      default:
        return state;
    }

    state.updatedAt = now;
    state.version += 1;
    return state;
  }

  global.FLASH_FAMA_ENGINE = {
    ACT_DURATIONS,
    ACT_LABELS,
    HEADLINE_TEMPLATES,
    createInitialState,
    tickState,
    applyAction,
    generateHeadline,
  };
})(window);
