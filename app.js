(() => {
  "use strict";

  const CONFIG = window.ONDE_NO_RIO_CONFIG || {};
  const TOTAL_ROUNDS = CONFIG.TOTAL_ROUNDS || 5;
  const ROUND_TIME_SECONDS = CONFIG.ROUND_TIME_SECONDS || 120;
  const PERFECT_DISTANCE_METERS = CONFIG.PERFECT_DISTANCE_METERS || 300;
  const ZERO_SCORE_DISTANCE_METERS = CONFIG.ZERO_SCORE_DISTANCE_METERS || 20000;

  // Limites geográficos do Município do Rio de Janeiro (Continente + Ilha do Governador)
  const RIO_BOUNDS = {
    minLat: -23.045,
    maxLat: -22.770,
    minLng: -43.790,
    maxLng: -43.155
  };

  const RIO_POLYGONS = [
    // Continente (município do Rio, evitando Baía de Guanabara, oceano e municípios vizinhos)
    [
      [-22.925, -43.785],
      [-22.975, -43.700],
      [-23.010, -43.650],
      [-23.035, -43.560],
      [-23.030, -43.470],
      [-23.012, -43.365],
      [-23.015, -43.305],
      [-23.000, -43.265],
      [-22.990, -43.225],
      [-22.987, -43.190],
      [-22.968, -43.168],
      [-22.952, -43.162],
      [-22.925, -43.172],
      [-22.900, -43.168],
      [-22.892, -43.190],
      [-22.875, -43.225],
      [-22.845, -43.245],
      [-22.815, -43.275],
      [-22.802, -43.305],
      [-22.805, -43.365],
      [-22.818, -43.405],
      [-22.845, -43.420],
      [-22.855, -43.470],
      [-22.870, -43.535],
      [-22.865, -43.595],
      [-22.875, -43.680],
      [-22.890, -43.755]
    ],
    // Ilha do Governador
    [
      [-22.778, -43.210],
      [-22.785, -43.168],
      [-22.814, -43.168],
      [-22.828, -43.204],
      [-22.814, -43.238],
      [-22.790, -43.242]
    ]
  ];

  const RIO_CENTER = [-22.915, -43.38];
  const MAX_PANORAMA_ATTEMPTS = 8;
  const STREET_VIEW_TIMEOUT_MS = 12000;

  // Estado da aplicação
  const state = {
    mapsLoaded: false,
    mapsLoadPromise: null,
    roadPointsPromise: null,
    roadPoints: [],
    roadPointIndex: 0,
    isLoadingRound: false,
    googleBlocked: null,
    panorama: null,
    svService: null,
    guessMap: null,
    resultMap: null,
    summaryMap: null,
    guessMarker: null,
    guessLatLng: null,
    currentRound: 0,
    totalScore: 0,
    rounds: [],
    usedPanoIds: new Set(),
    currentTarget: null,
    currentNeighborhoodPromise: null,
    timerId: null,
    secondsLeft: ROUND_TIME_SECONDS,
    isRoundActive: false,
    isLockedPano: false
  };

  // Referências de DOM
  const el = {
    themeToggle: document.getElementById("theme-toggle"),
    startScreen: document.getElementById("start-screen"),
    gameScreen: document.getElementById("game-screen"),
    summaryScreen: document.getElementById("summary-screen"),
    startBtn: document.getElementById("start-btn"),
    hudRound: document.getElementById("hud-round"),
    hudTimer: document.getElementById("hud-timer"),
    timerPill: document.getElementById("timer-pill"),
    hudScore: document.getElementById("hud-score"),
    streetView: document.getElementById("street-view"),
    loadingOverlay: document.getElementById("loading-overlay"),
    loadingText: document.getElementById("loading-text"),
    errorOverlay: document.getElementById("error-overlay"),
    errorMessage: document.getElementById("error-message"),
    retryBtn: document.getElementById("retry-btn"),
    timeoutBanner: document.getElementById("timeout-banner"),
    guessPanel: document.getElementById("guess-panel"),
    expandMapBtn: document.getElementById("expand-map-btn"),
    mobileMapToggle: document.getElementById("mobile-map-toggle"),
    closeMobileMapBtn: document.getElementById("close-mobile-map-btn"),
    confirmGuessBtn: document.getElementById("confirm-guess-btn"),
    roundResultModal: document.getElementById("round-result-modal"),
    resultRoundLabel: document.getElementById("result-round-label"),
    resultNeighborhood: document.getElementById("result-neighborhood"),
    resultPoints: document.getElementById("result-points"),
    resultScoreBar: document.getElementById("result-score-bar"),
    resultDistanceText: document.getElementById("result-distance-text"),
    nextRoundBtn: document.getElementById("next-round-btn"),
    summaryTotalScore: document.getElementById("summary-total-score"),
    summarySubtitle: document.getElementById("summary-subtitle"),
    summaryRoundsList: document.getElementById("summary-rounds-list"),
    shareBtn: document.getElementById("share-btn"),
    playAgainBtn: document.getElementById("play-again-btn")
  };

  // =========================================================
  // TEMA CLARO / ESCURO
  // =========================================================
  function initTheme() {
    const saved = localStorage.getItem("onde-no-rio-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("onde-no-rio-theme", next);
  }

  // =========================================================
  // CARREGAMENTO DO GOOGLE MAPS JAVASCRIPT API
  // =========================================================
  function loadGoogleMapsApi() {
    if (state.googleBlocked) return Promise.reject(new Error(state.googleBlocked));
    if (state.mapsLoaded && window.google && window.google.maps) return Promise.resolve();
    if (state.mapsLoadPromise) return state.mapsLoadPromise;

    const apiKey = (CONFIG.GOOGLE_MAPS_API_KEY || "").trim();
    if (!apiKey || apiKey === "SUA_API_KEY_AQUI") {
      return Promise.reject(new Error("Chave da Google Maps API não configurada em config.js."));
    }

    const callbackName = "__ondeNoRioMapsReady";
    state.mapsLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const clean = () => {
        clearTimeout(timeout);
        delete window[callbackName];
        script.onerror = null;
      };
      const fail = (message) => {
        clean();
        script.remove();
        reject(new Error(message));
      };
      const timeout = setTimeout(() => fail("O Google Maps demorou para responder. Tente novamente."), STREET_VIEW_TIMEOUT_MS);
      window.gm_authFailure = () => {
        state.googleBlocked = "O Google recusou a chave ou o acesso à API. Verifique a configuração e a cota no Google Cloud antes de recarregar a página.";
        state.isRoundActive = false;
        if (!state.mapsLoaded) fail(state.googleBlocked);
        showError(state.googleBlocked);
      };
      window[callbackName] = () => {
        state.mapsLoaded = true;
        clean();
        resolve();
      };

      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&callback=${callbackName}`;
      script.async = true;
      script.defer = true;
      script.onerror = () => fail("Falha ao carregar o script do Google Maps. Verifique sua conexão.");
      document.head.appendChild(script);
    }).catch((error) => {
      state.mapsLoadPromise = null;
      throw error;
    });
    return state.mapsLoadPromise;
  }

  // =========================================================
  // GEOMETRIA, DISTÂNCIA E PONTUAÇÃO
  // =========================================================
  function pointInPolygon(lat, lng, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i][0];
      const yi = polygon[i][1];
      const xj = polygon[j][0];
      const yj = polygon[j][1];

      const intersect =
        yi > lng !== yj > lng &&
        lat < ((xj - xi) * (lng - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isInsideRio(lat, lng) {
    return RIO_POLYGONS.some((poly) => pointInPolygon(lat, lng, poly));
  }

  // A base contém coordenadas de vias públicas da Prefeitura do Rio, não dados do Google.
  // Carrega uma vez, embaralha e reutiliza durante toda a sessão.
  function loadRoadPoints() {
    if (state.roadPoints.length) return Promise.resolve();
    if (state.roadPointsPromise) return state.roadPointsPromise;

    state.roadPointsPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), STREET_VIEW_TIMEOUT_MS);
      try {
        const response = await fetch("road-points.json", { signal: controller.signal });
        if (!response.ok) throw new Error("Base de vias indisponível.");
        const data = await response.json();
        if (!Array.isArray(data.points)) throw new Error("Base de vias inválida.");
        const points = data.points.filter((p) =>
          Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && isInsideRio(p[0], p[1])
        );
        if (!points.length) throw new Error("Base de vias vazia.");
        // Fisher–Yates: sorteio sem repetir candidatos até percorrer a base.
        for (let i = points.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [points[i], points[j]] = [points[j], points[i]];
        }
        state.roadPoints = points;
        state.roadPointIndex = 0;
      } catch (_) {
        throw new Error("Não foi possível carregar a base de ruas. Tente novamente; nenhuma pesquisa no Street View foi iniciada.");
      } finally {
        clearTimeout(timeout);
        state.roadPointsPromise = null;
      }
    })();
    return state.roadPointsPromise;
  }

  function generateRandomRioPoint() {
    if (!state.roadPoints.length) throw new Error("Base de ruas não carregada.");
    const [lat, lng] = state.roadPoints[state.roadPointIndex];
    state.roadPointIndex = (state.roadPointIndex + 1) % state.roadPoints.length;
    return { lat, lng };
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Pontuação progressiva de 100 até 0 (100 pts até 300 m, 0 pts a partir de 20 km)
  function calculateScore(distanceMeters) {
    if (distanceMeters <= PERFECT_DISTANCE_METERS) return 100;
    if (distanceMeters >= ZERO_SCORE_DISTANCE_METERS) return 0;

    const ratio =
      (distanceMeters - PERFECT_DISTANCE_METERS) /
      (ZERO_SCORE_DISTANCE_METERS - PERFECT_DISTANCE_METERS);
    const raw = 100 * Math.pow(1 - ratio, 1.8);
    return Math.max(0, Math.min(100, Math.round(raw)));
  }

  function formatDistance(meters) {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
  }

  function formatTime(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  // =========================================================
  // SORTEIO ALEATÓRIO NO STREET VIEW + BAIRRO (NOMINATIM)
  // =========================================================
  function queryPanorama(point, radius) {
    if (state.googleBlocked) return Promise.reject(new Error(state.googleBlocked));
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (error) reject(error);
        else resolve(data);
      };
      const handleFailure = (status) => {
        const code = [status?.code, status?.status, status?.message, status].join(" ");
        if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QUOTA|RATE_LIMIT|TOO_MANY_REQUESTS|\\b429\\b/i.test(code)) {
          state.googleBlocked = "O Google informou que o limite de requisições foi atingido. Confira a cota no Google Cloud e recarregue a página quando estiver disponível.";
          finish(new Error(state.googleBlocked));
        } else if (/REQUEST_DENIED|PERMISSION_DENIED|UNAUTHENTICATED/i.test(code)) {
          state.googleBlocked = "O acesso ao Street View foi recusado. Verifique a chave e as permissões no Google Cloud.";
          finish(new Error(state.googleBlocked));
        } else if (/ZERO_RESULTS/i.test(code)) {
          finish(null, null);
        } else {
          finish(new Error("O Street View não respondeu corretamente. A busca foi interrompida para evitar novas consultas. Tente novamente."));
        }
      };
      const timeout = setTimeout(() => finish(new Error("O Street View demorou para responder. A busca foi interrompida; tente novamente.")), STREET_VIEW_TIMEOUT_MS);
      try {
        const pending = state.svService.getPanorama(
          {
            location: point,
            radius,
            sources: [
              google.maps.StreetViewSource.GOOGLE,
              google.maps.StreetViewSource.OUTDOOR
            ],
            preference: google.maps.StreetViewPreference.NEAREST
          },
          (data, status) => {
            if (state.googleBlocked) finish(new Error(state.googleBlocked));
            else if (status === google.maps.StreetViewStatus.OK) {
              finish(null, data && data.location && data.location.latLng ? data : null);
            } else handleFailure(status);
          }
        );
        // A API atual também retorna uma Promise; evita rejeições sem tratamento.
        if (pending && typeof pending.catch === "function") pending.catch(handleFailure);
      } catch (error) {
        handleFailure(error);
      }
    });
  }

  async function findRandomRioPanorama() {
    if (!state.svService) {
      state.svService = new google.maps.StreetViewService();
    }

    await loadRoadPoints();
    for (let attempt = 0; attempt < MAX_PANORAMA_ATTEMPTS; attempt++) {
      const candidate = generateRandomRioPoint();
      const radius = attempt < 6 ? 80 : 150;
      const data = await queryPanorama(candidate, radius);

      if (!data) continue;

      // Descarta panoramas isolados com os metadados da própria consulta,
      // sem fazer outra chamada à API nem carregar a imagem.
      const panoId = data.location.pano;
      if (!Array.isArray(data.links) || !data.links.some((link) => link && link.pano && link.pano !== panoId)) continue;
      const lat = data.location.latLng.lat();
      const lng = data.location.latLng.lng();

      if (!panoId || state.usedPanoIds.has(panoId)) continue;
      if (haversineMeters(candidate.lat, candidate.lng, lat, lng) > radius) continue;
      if (!isInsideRio(lat, lng)) continue;

      state.usedPanoIds.add(panoId);
      return {
        panoId,
        lat,
        lng,
        description: data.location.description || ""
      };
    }

    throw new Error("Não encontramos um panorama válido em oito tentativas. Tente novamente para sortear outros pontos.");
  }

  function extractNeighborhoodFromDescription(description) {
    if (!description) return "Rio de Janeiro";
    const parts = description.split(/[-,]/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      if (
        !/^(rio de janeiro|rj|brasil|brazil)$/i.test(part) &&
        !/^(av\.|avenida|r\.|rua|estr\.|estrada|rod\.|rodovia|tv\.|travessa|pç\.|praça)/i.test(part)
      ) {
        return part;
      }
    }
    return "Rio de Janeiro";
  }

  async function fetchNeighborhoodName(lat, lng, fallbackDescription) {
    try {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
        `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}` +
        `&zoom=18&addressdetails=1&accept-language=pt-BR`;

      const response = await fetch(url, {
        headers: { Accept: "application/json" }
      });

      if (!response.ok) throw new Error("Nominatim indisponível");
      const json = await response.json();
      const addr = json.address || {};

      const neighborhood =
        addr.suburb ||
        addr.neighbourhood ||
        addr.city_district ||
        addr.quarter ||
        addr.hamlet ||
        addr.village;

      if (neighborhood) return neighborhood;
    } catch (_) {
      // Usa fallback silenciosamente se Nominatim falhar
    }

    return extractNeighborhoodFromDescription(fallbackDescription);
  }

  // =========================================================
  // STREET VIEW (INSTANCIADO 1 ÚNICA VEZ E TRAVADO EM 360°)
  // =========================================================
  function ensurePanoramaInstance(target) {
    const initialPov = { heading: Math.floor(Math.random() * 360), pitch: 0 };

    if (!state.panorama) {
      state.panorama = new google.maps.StreetViewPanorama(el.streetView, {
        pano: target.panoId,
        pov: initialPov,
        zoom: 1,
        addressControl: false,
        showRoadLabels: false,
        linksControl: false,
        clickToGo: false,
        enableCloseButton: false,
        fullscreenControl: false,
        motionTracking: false,
        motionTrackingControl: false,
        panControl: true,
        zoomControl: true
      });

      // Garante que o jogador não consiga sair do ponto sorteado
      state.panorama.addListener("pano_changed", () => {
        if (state.isLockedPano && state.currentTarget) {
          const current = state.panorama.getPano();
          if (current && current !== state.currentTarget.panoId) {
            state.panorama.setPano(state.currentTarget.panoId);
          }
        }
      });
    } else {
      state.isLockedPano = false;
      state.panorama.setPano(target.panoId);
      state.panorama.setPov(initialPov);
      state.panorama.setZoom(1);
    }

    state.isLockedPano = true;
  }

  // =========================================================
  // MAPAS LEAFLET (PALPITE, RESULTADO E RESUMO)
  // =========================================================
  function createPinIcon(className) {
    return L.divIcon({
      className: "",
      html: `<div class="pin-marker ${className}"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
  }

  function addOsmTileLayer(map) {
    return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19
    }).addTo(map);
  }

  function initGuessMap() {
    if (state.guessMap) {
      resetGuessMap();
      return;
    }

    state.guessMap = L.map("guess-map", {
      center: RIO_CENTER,
      zoom: 11,
      zoomControl: true,
      maxBounds: [
        [-23.25, -44.05],
        [-22.60, -42.95]
      ]
    });

    addOsmTileLayer(state.guessMap);

    state.guessMap.on("click", (evt) => {
      if (!state.isRoundActive) return;
      placeGuessPin(evt.latlng);
    });
  }

  function resetGuessMap() {
    if (state.guessMarker && state.guessMap) {
      state.guessMap.removeLayer(state.guessMarker);
      state.guessMarker = null;
    }
    state.guessLatLng = null;
    el.confirmGuessBtn.disabled = true;
    el.confirmGuessBtn.textContent = "Selecione um ponto no mapa";

    if (state.guessMap) {
      state.guessMap.setView(RIO_CENTER, 11, { animate: false });
      setTimeout(() => state.guessMap.invalidateSize(), 60);
    }
  }

  function placeGuessPin(latlng) {
    state.guessLatLng = { lat: latlng.lat, lng: latlng.lng };

    if (!state.guessMarker) {
      state.guessMarker = L.marker([latlng.lat, latlng.lng], {
        icon: createPinIcon("pin-guess")
      }).addTo(state.guessMap);
    } else {
      state.guessMarker.setLatLng([latlng.lat, latlng.lng]);
    }

    el.confirmGuessBtn.disabled = false;
    el.confirmGuessBtn.textContent = "Confirmar palpite";
  }

  function renderResultMap(guess, actual) {
    if (state.resultMap) {
      state.resultMap.remove();
      state.resultMap = null;
    }

    state.resultMap = L.map("result-map", {
      zoomControl: false,
      attributionControl: true
    });

    addOsmTileLayer(state.resultMap);

    const guessPoint = [guess.lat, guess.lng];
    const actualPoint = [actual.lat, actual.lng];

    L.marker(guessPoint, { icon: createPinIcon("pin-guess") }).addTo(state.resultMap);
    L.marker(actualPoint, { icon: createPinIcon("pin-actual") }).addTo(state.resultMap);

    L.polyline([guessPoint, actualPoint], {
      color: "#64748b",
      weight: 2.5,
      dashArray: "6 6",
      opacity: 0.9
    }).addTo(state.resultMap);

    const bounds = L.latLngBounds([guessPoint, actualPoint]);
    state.resultMap.fitBounds(bounds, { padding: [46, 46], maxZoom: 15 });
    setTimeout(() => state.resultMap.invalidateSize(), 80);
  }

  function renderSummaryMap(rounds) {
    if (state.summaryMap) {
      state.summaryMap.remove();
      state.summaryMap = null;
    }

    state.summaryMap = L.map("summary-map", {
      zoomControl: true,
      attributionControl: true
    });

    addOsmTileLayer(state.summaryMap);

    const allPoints = [];
    rounds.forEach((r) => {
      const g = [r.guess.lat, r.guess.lng];
      const a = [r.actual.lat, r.actual.lng];
      allPoints.push(g, a);

      L.marker(g, { icon: createPinIcon("pin-guess") })
        .bindTooltip(`Rodada ${r.round} — Seu palpite`)
        .addTo(state.summaryMap);

      L.marker(a, { icon: createPinIcon("pin-actual") })
        .bindTooltip(`Rodada ${r.round} — ${r.neighborhood} (${r.score} pts)`)
        .addTo(state.summaryMap);

      L.polyline([g, a], {
        color: "#64748b",
        weight: 2,
        dashArray: "5 5",
        opacity: 0.8
      }).addTo(state.summaryMap);
    });

    if (allPoints.length) {
      state.summaryMap.fitBounds(L.latLngBounds(allPoints), { padding: [32, 32], maxZoom: 14 });
    } else {
      state.summaryMap.setView(RIO_CENTER, 11);
    }

    setTimeout(() => state.summaryMap.invalidateSize(), 80);
  }

  // =========================================================
  // TEMPORIZADOR (2 MINUTOS)
  // =========================================================
  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    state.secondsLeft = ROUND_TIME_SECONDS;
    updateTimerDisplay();

    state.timerId = setInterval(() => {
      state.secondsLeft -= 1;
      updateTimerDisplay();

      if (state.secondsLeft <= 0) {
        stopTimer();
        handleTimeExpired();
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    el.hudTimer.textContent = formatTime(Math.max(0, state.secondsLeft));
    if (state.secondsLeft <= 20 && state.secondsLeft > 0) {
      el.timerPill.classList.add("warning");
    } else {
      el.timerPill.classList.remove("warning");
    }
  }

  // Depois dos 2 minutos: somem as imagens e fica só o mapa pro jogador marcar
  function handleTimeExpired() {
    el.timerPill.classList.add("warning");
    el.gameScreen.classList.add("time-expired");
    el.timeoutBanner.classList.remove("hidden");
    el.guessPanel.classList.remove("expanded");
    el.guessPanel.classList.add("mobile-open");

    if (state.guessMap) {
      setTimeout(() => state.guessMap.invalidateSize(), 240);
    }
  }

  // =========================================================
  // FLUXO DO JOGO
  // =========================================================
  function switchScreen(activeScreen) {
    [el.startScreen, el.gameScreen, el.summaryScreen].forEach((scr) => {
      const isActive = scr === activeScreen;
      scr.classList.toggle("active", isActive);
      scr.setAttribute("aria-hidden", String(!isActive));
    });
  }

  function showLoading(message) {
    el.loadingText.textContent = message;
    el.loadingOverlay.classList.remove("hidden");
  }

  function hideLoading() {
    el.loadingOverlay.classList.add("hidden");
  }

  function showError(message) {
    hideLoading();
    stopTimer();
    el.errorMessage.textContent = message;
    el.errorOverlay.classList.remove("hidden");
    el.retryBtn.disabled = Boolean(state.googleBlocked);
  }

  function hideError() {
    el.errorOverlay.classList.add("hidden");
  }

  function updateHud() {
    el.hudRound.textContent = `${state.currentRound} / ${TOTAL_ROUNDS}`;
    el.hudScore.textContent = String(state.totalScore);
  }

  async function startNewGame() {
    if (state.isLoadingRound || state.isRoundActive || state.googleBlocked) return;
    state.isLoadingRound = true;
    state.currentRound = 0;
    state.totalScore = 0;
    state.rounds = [];
    state.usedPanoIds.clear();

    switchScreen(el.gameScreen);
    hideError();
    showLoading("Conectando ao Street View...");

    try {
      await loadRoadPoints();
      await loadGoogleMapsApi();
      initGuessMap();
      await loadNextRound();
    } catch (err) {
      showError(err.message || "Erro ao iniciar o jogo.");
    } finally {
      state.isLoadingRound = false;
    }
  }

  async function startNextRound() {
    if (state.isLoadingRound || state.isRoundActive || state.googleBlocked || state.currentRound >= TOTAL_ROUNDS) return;
    if (state.rounds.length !== state.currentRound) return;
    state.isLoadingRound = true;
    try {
      await loadNextRound();
    } finally {
      state.isLoadingRound = false;
    }
  }

  async function loadNextRound() {
    state.currentRound += 1;
    state.isRoundActive = false;

    el.roundResultModal.classList.add("hidden");
    el.gameScreen.classList.remove("time-expired");
    el.timeoutBanner.classList.add("hidden");
    el.timerPill.classList.remove("warning");
    el.guessPanel.classList.remove("expanded", "mobile-open");
    el.mobileMapToggle.textContent = "Abrir mapa";

    updateHud();
    resetGuessMap();
    showLoading(`Sorteando local da rodada ${state.currentRound}...`);

    try {
      const target = await findRandomRioPanorama();
      state.currentTarget = target;

      // Busca o nome do bairro em paralelo enquanto o jogador analisa o 360°
      state.currentNeighborhoodPromise = fetchNeighborhoodName(
        target.lat,
        target.lng,
        target.description
      );

      if (state.googleBlocked) throw new Error(state.googleBlocked);
      ensurePanoramaInstance(target);
      if (state.googleBlocked) throw new Error(state.googleBlocked);
      hideLoading();

      state.isRoundActive = true;
      startTimer();
    } catch (err) {
      state.currentRound -= 1;
      state.currentTarget = null;
      updateHud();
      showError(err.message || "Não foi possível sortear uma localização.");
    }
  }

  async function confirmGuess() {
    if (!state.isRoundActive || !state.guessLatLng || !state.currentTarget) return;

    state.isRoundActive = false;
    stopTimer();

    el.confirmGuessBtn.disabled = true;
    el.confirmGuessBtn.textContent = "Calculando...";

    const actual = {
      lat: state.currentTarget.lat,
      lng: state.currentTarget.lng
    };
    const guess = { ...state.guessLatLng };

    const distanceMeters = haversineMeters(guess.lat, guess.lng, actual.lat, actual.lng);
    const score = calculateScore(distanceMeters);
    const neighborhood = await state.currentNeighborhoodPromise;

    state.totalScore += score;
    state.rounds.push({
      round: state.currentRound,
      neighborhood,
      distanceMeters,
      score,
      guess,
      actual
    });

    updateHud();

    // Preenche modal de resultado da rodada
    el.resultRoundLabel.textContent = `Rodada ${state.currentRound} de ${TOTAL_ROUNDS}`;
    el.resultNeighborhood.textContent = neighborhood;
    el.resultPoints.textContent = String(score);
    el.resultScoreBar.style.width = "0%";
    el.resultDistanceText.innerHTML =
      distanceMeters <= PERFECT_DISTANCE_METERS
        ? `Você acertou a <strong>${formatDistance(distanceMeters)}</strong> do ponto exato (pontuação máxima!).`
        : `Seu palpite ficou a <strong>${formatDistance(distanceMeters)}</strong> do local real.`;

    el.nextRoundBtn.textContent =
      state.currentRound < TOTAL_ROUNDS ? "Próxima rodada" : "Ver resultado final";

    el.roundResultModal.classList.remove("hidden");
    renderResultMap(guess, actual);

    requestAnimationFrame(() => {
      el.resultScoreBar.style.width = `${score}%`;
    });
  }

  function showSummaryScreen() {
    el.roundResultModal.classList.add("hidden");
    switchScreen(el.summaryScreen);

    el.summaryTotalScore.textContent = String(state.totalScore);

    const avgMeters =
      state.rounds.reduce((acc, r) => acc + r.distanceMeters, 0) / Math.max(1, state.rounds.length);
    el.summarySubtitle.textContent = `Distância média de erro: ${formatDistance(avgMeters)}`;

    el.summaryRoundsList.innerHTML = "";
    state.rounds.forEach((r) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <div class="summary-round-info">
          <strong>${r.round}. ${escapeHtml(r.neighborhood)}</strong>
          <span>Distância: ${formatDistance(r.distanceMeters)}</span>
        </div>
        <span class="summary-round-score">${r.score} pts</span>
      `;
      el.summaryRoundsList.appendChild(li);
    });

    renderSummaryMap(state.rounds);
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  async function copySummaryToClipboard() {
    const lines = [
      `Onde no Rio? — ${state.totalScore}/500 pontos`,
      ...state.rounds.map(
        (r) => `R${r.round}: ${r.neighborhood} · ${formatDistance(r.distanceMeters)} (${r.score} pts)`
      )
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const original = el.shareBtn.textContent;
      el.shareBtn.textContent = "Resultado copiado!";
      setTimeout(() => {
        el.shareBtn.textContent = original;
      }, 2000);
    } catch (_) {
      el.shareBtn.textContent = "Não foi possível copiar";
    }
  }

  // =========================================================
  // EVENTOS
  // =========================================================
  function bindEvents() {
    el.themeToggle.addEventListener("click", toggleTheme);
    el.startBtn.addEventListener("click", startNewGame);
    el.retryBtn.addEventListener("click", () => {
      if (state.isLoadingRound || state.googleBlocked) return;
      hideError();
      if (state.currentRound === 0) {
        startNewGame();
      } else {
        startNextRound();
      }
    });

    el.confirmGuessBtn.addEventListener("click", confirmGuess);

    el.nextRoundBtn.addEventListener("click", () => {
      if (state.isLoadingRound || state.isRoundActive || el.roundResultModal.classList.contains("hidden")) return;
      if (state.currentRound < TOTAL_ROUNDS) {
        startNextRound();
      } else {
        showSummaryScreen();
      }
    });

    el.playAgainBtn.addEventListener("click", startNewGame);
    el.shareBtn.addEventListener("click", copySummaryToClipboard);

    // Expandir / reduzir mapa no desktop
    el.expandMapBtn.addEventListener("click", () => {
      el.guessPanel.classList.toggle("expanded");
      if (state.guessMap) {
        setTimeout(() => state.guessMap.invalidateSize(), 230);
      }
    });

    // Abrir / fechar mapa no mobile
    el.mobileMapToggle.addEventListener("click", () => {
      const opened = el.guessPanel.classList.toggle("mobile-open");
      el.mobileMapToggle.textContent = opened ? "Ver imagem" : "Abrir mapa";
      if (opened && state.guessMap) {
        setTimeout(() => state.guessMap.invalidateSize(), 230);
      }
    });

    el.closeMobileMapBtn.addEventListener("click", () => {
      el.guessPanel.classList.remove("mobile-open");
      el.mobileMapToggle.textContent = "Abrir mapa";
    });

    // Atalhos de teclado (Enter confirma palpite / avança rodada)
    window.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter") {
        if (!el.roundResultModal.classList.contains("hidden")) {
          el.nextRoundBtn.click();
        } else if (state.isRoundActive && !el.confirmGuessBtn.disabled) {
          confirmGuess();
        }
      }
    });
  }

  initTheme();
  bindEvents();
})();
