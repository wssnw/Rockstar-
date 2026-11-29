const moods = [
  ["#a855f7", "#06b6d4", "#22c55e"],
  ["#ef4444", "#f97316", "#ec4899"],
  ["#22c55e", "#eab308", "#06b6d4"],
  ["#6366f1", "#ec4899", "#f97316"],
  ["#14b8a6", "#8b5cf6", "#ef4444"]
];

const LIKES_KEY = "rockstar_likes_v8";
const TITLES_KEY = "rockstar_custom_titles_v8";
const COVERS_KEY = "rockstar_custom_covers_v8";
const PLAYS_KEY = "rockstar_play_counts_v8";
const PLAYLISTS_KEY = "rockstar_playlists_v8";
const SCENE_KEY = "rockstar_scene_v1";

const DB_NAME = "RockstarVault_v4";
const DB_TRACKS = "tracks";
const DB_COVERS = "covers";

const audio = document.getElementById("audioPlayer");
const ambientArtBg = document.getElementById("ambientArtBg");
const fileInput = document.getElementById("fileInput");
const coverInput = document.getElementById("coverInput");
const clearSavedBtn = document.getElementById("clearSavedBtn");
const filterInput = document.getElementById("filterInput");
const libraryList = document.getElementById("libraryList");
const likedList = document.getElementById("likedList");
const libraryMeta = document.getElementById("libraryMeta");
const viewHeading = document.getElementById("viewHeading");
const playViewBtn = document.getElementById("playViewBtn");
const libCount = document.getElementById("libCount");
const likedCount = document.getElementById("likedCount");
const trackCounter = document.getElementById("trackCounter");
const playLikedBtn = document.getElementById("playLikedBtn");
const nowCoverBtn = document.getElementById("nowCoverBtn");
const snowField = document.getElementById("snowField");
const leafField = document.getElementById("leafField");

const newPlaylistBtn = document.getElementById("newPlaylistBtn");
const playlistCreateRow = document.getElementById("playlistCreateRow");
const playlistNameInput = document.getElementById("playlistNameInput");
const savePlaylistBtn = document.getElementById("savePlaylistBtn");
const playlistListEl = document.getElementById("playlistList");

const playBtn = document.getElementById("playBtn");
const playIcon = document.getElementById("playIcon");
const pauseIcon = document.getElementById("pauseIcon");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const shuffleBtn = document.getElementById("shuffleBtn");
const repeatBtn = document.getElementById("repeatBtn");
const nowLikeBtn = document.getElementById("nowLikeBtn");
const abLoopBtn = document.getElementById("abLoopBtn");
const speedBtn = document.getElementById("speedBtn");

const openSheetZone = document.getElementById("openSheetZone");
const nowSheet = document.getElementById("nowSheet");
const closeSheetBtn = document.getElementById("closeSheetBtn");
const sheetArtFrame = document.getElementById("sheetArtFrame");
const sheetArtImg = document.getElementById("sheetArtImg");
const sheetArtFallback = document.getElementById("sheetArtFallback");
const sheetTitle = document.getElementById("sheetTitle");
const sheetSub = document.getElementById("sheetSub");
const sheetTrack = document.getElementById("sheetTrack");
const sheetBeatCanvas = document.getElementById("sheetBeatCanvas");
const sheetThumb = document.getElementById("sheetThumb");
const sheetCur = document.getElementById("sheetCur");
const sheetRem = document.getElementById("sheetRem");
const sheetPrevBtn = document.getElementById("sheetPrevBtn");
const sheetPlayBtn = document.getElementById("sheetPlayBtn");
const sheetNextBtn = document.getElementById("sheetNextBtn");
const sheetShuffleBtn = document.getElementById("sheetShuffleBtn");
const sheetRepeatBtn = document.getElementById("sheetRepeatBtn");

const beatScrubber = document.getElementById("beatScrubber");
const beatCanvas = document.getElementById("beatCanvas");
const beatThumb = document.getElementById("beatThumb");
const curTime = document.getElementById("curTime");
const remTime = document.getElementById("remTime");
const nowTitle = document.getElementById("nowTitle");
const nowSub = document.getElementById("nowSub");
const playerCoverFrame = document.getElementById("playerCoverFrame");
const playerCoverImg = document.getElementById("playerCoverImg");
const playerCoverFallback = document.getElementById("playerCoverFallback");

let tracks = [];
let currentIndex = -1;
let currentUrl = null;
let editingTitle = null;
let pendingCoverTrack = null;
let activePlaylistId = null;
let countedCurrentPlay = false;

let isShuffle = false;
let repeatMode = "off";
let isScrubbing = false;
let isSheetScrubbing = false;

let loopA = null;
let loopB = null;
const speeds = [0.85, 1, 1.15, 1.35];
let speedIdx = 1;

let likedSet = new Set(readJson(LIKES_KEY, []));
let customTitles = readJson(TITLES_KEY, {});
let customCovers = readJson(COVERS_KEY, {});
let playCounts = readJson(PLAYS_KEY, {});
let playlists = readJson(PLAYLISTS_KEY, []);
let activeScene = localStorage.getItem(SCENE_KEY) || "night";

let audioCtx = null;
let analyser = null;
let freqData = null;
let smoothEnergy = 0;

let lastMediaTapTime = 0;
let mediaTapCount = 0;
let mediaTapTimer = null;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function openVaultDb() {
  return new Promise((resolve) => {
    if (!("indexedDB" in window)) return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_TRACKS)) {
          db.createObjectStore(DB_TRACKS, { keyPath: "id", autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(DB_COVERS)) {
          db.createObjectStore(DB_COVERS, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function persistTracksToDb(newItems) {
  openVaultDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(DB_TRACKS, "readwrite");
      const store = tx.objectStore(DB_TRACKS);
      for (const item of newItems) {
        try {
          const r = store.add({ file: item.file, rawName: item.rawName });
          r.onsuccess = () => { item.dbId = r.result; };
        } catch {}
      }
    } catch {}
  });
}

function loadSavedTracksFromDb() {
  return openVaultDb().then((db) => {
    if (!db) return [];
    try {
      return new Promise((resolve) => {
        const tx = db.transaction(DB_TRACKS, "readonly");
        const req = tx.objectStore(DB_TRACKS).getAll();
        req.onsuccess = () => {
          const rows = (req.result || []).filter((x) => x && x.file);
          resolve(rows.map((x) => ({ file: x.file, rawName: x.rawName || rawTitle(x.file.name), dbId: x.id })));
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  });
}

function clearSavedTracksDb() {
  openVaultDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction([DB_TRACKS, DB_COVERS], "readwrite");
      tx.objectStore(DB_TRACKS).clear();
      tx.objectStore(DB_COVERS).clear();
    } catch {}
  });
}

function saveCoverEntry(key, dataUrl) {
  if (!key || !dataUrl) return;
  customCovers[key] = dataUrl;
  writeJson(COVERS_KEY, customCovers);
  openVaultDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(DB_COVERS, "readwrite");
      tx.objectStore(DB_COVERS).put({ key, dataUrl });
    } catch {}
  });
}

function loadSavedCoversFromDb() {
  return openVaultDb().then((db) => {
    if (!db) return {};
    try {
      return new Promise((resolve) => {
        const tx = db.transaction(DB_COVERS, "readonly");
        const req = tx.objectStore(DB_COVERS).getAll();
        req.onsuccess = () => {
          const out = {};
          for (const row of (req.result || [])) {
            if (row && row.key && row.dataUrl) out[row.key] = row.dataUrl;
          }
          resolve(out);
        };
        req.onerror = () => resolve({});
      });
    } catch {
      return {};
    }
  });
}

function applyScene(scene) {
  activeScene = scene;
  document.body.dataset.scene = scene;
  try { localStorage.setItem(SCENE_KEY, scene); } catch {}
  document.querySelectorAll(".scene-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.scene === scene);
  });
}

function buildParticles() {
  if (snowField) {
    for (let i = 0; i < 32; i++) {
      const f = document.createElement("span");
      f.className = "flake";
      const sz = 2 + Math.random() * 3.5;
      f.style.width = `${sz}px`;
      f.style.height = `${sz}px`;
      f.style.left = `${Math.random() * 100}%`;
      f.style.opacity = String(0.35 + Math.random() * 0.55);
      f.style.animationDuration = `${7 + Math.random() * 8}s`;
      f.style.animationDelay = `-${Math.random() * 10}s`;
      snowField.appendChild(f);
    }
  }
  if (leafField) {
    const leafColors = ["#f97316", "#eab308", "#dc2626", "#d97706"];
    for (let i = 0; i < 24; i++) {
      const lf = document.createElement("span");
      lf.className = "leaf";
      lf.style.left = `${Math.random() * 100}%`;
      lf.style.background = leafColors[i % leafColors.length];
      lf.style.opacity = String(0.5 + Math.random() * 0.45);
      lf.style.animationDuration = `${8 + Math.random() * 8}s`;
      lf.style.animationDelay = `-${Math.random() * 10}s`;
      leafField.appendChild(lf);
    }
  }
}

buildParticles();
applyScene(activeScene);

document.querySelectorAll(".scene-chip").forEach((chip) => {
  chip.addEventListener("click", () => applyScene(chip.dataset.scene));
});

function initBeatAnalyser() {
  if (audioCtx) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
    const src = audioCtx.createMediaElementSource(audio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    src.connect(analyser);
    analyser.connect(audioCtx.destination);
  } catch {
    analyser = null;
  }
}

function rawTitle(filename) {
  return String(filename || "Track").replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim() || "Track";
}

function displayTitle(track) {
  return (track && customTitles[track.rawName]) || (track && track.rawName) || "Track";
}

function getCoverForTrack(track) {
  if (!track) return null;
  const disp = displayTitle(track);
  return customCovers[disp] || customCovers[track.rawName] || null;
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

function applyMood(index) {
  const [a, b, c] = moods[Math.abs(index) % moods.length];
  const st = document.documentElement.style;
  st.setProperty("--accent-1", a);
  st.setProperty("--accent-2", b);
  st.setProperty("--accent-3", c);
}

function applyCoverColors(dataUrl, fallbackIndex) {
  const st = document.documentElement.style;
  if (!dataUrl) {
    applyMood(fallbackIndex);
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      const sz = 36;
      c.width = sz;
      c.height = sz;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, sz, sz);
      const px = ctx.getImageData(0, 0, sz, sz).data;
      const colors = [];
      for (let i = 0; i < px.length; i += 12) {
        if (px[i + 3] < 128) continue;
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const lum = (r + g + b) / 3;
        if (sat > 0.22 && lum > 28 && lum < 242) {
          colors.push({
            r: Math.min(255, r * 1.18),
            g: Math.min(255, g * 1.18),
            b: Math.min(255, b * 1.18),
            score: sat * 1.6 + (lum / 255) * 0.5
          });
        }
      }
      if (!colors.length) {
        applyMood(fallbackIndex);
        return;
      }
      colors.sort((a, b) => b.score - a.score);
      const picked = [];
      for (const item of colors) {
        if (picked.every((p) => Math.hypot(p.r - item.r, p.g - item.g, p.b - item.b) > 55)) {
          picked.push(item);
        }
        if (picked.length === 3) break;
      }
      while (picked.length < 3) picked.push(colors[picked.length % colors.length]);
      st.setProperty("--accent-1", rgbToHex(picked[0].r, picked[0].g, picked[0].b));
      st.setProperty("--accent-2", rgbToHex(picked[1].r, picked[1].g, picked[1].b));
      st.setProperty("--accent-3", rgbToHex(picked[2].r, picked[2].g, picked[2].b));
    } catch {
      applyMood(fallbackIndex);
    }
  };
  img.src = dataUrl;
}

function updateTitleMarquee() {
  const box = document.getElementById("sheetMarquee");
  if (!box || !sheetTitle) return;
  sheetTitle.classList.remove("is-scrolling");
  sheetTitle.style.removeProperty("--scroll-dist");
  sheetTitle.style.removeProperty("--scroll-dur");
  requestAnimationFrame(() => {
    const overflow = sheetTitle.scrollWidth - box.clientWidth;
    if (overflow > 8) {
      const dist = -(overflow + 16);
      const dur = Math.max(5, Math.min(16, overflow / 38));
      sheetTitle.style.setProperty("--scroll-dist", `${dist}px`);
      sheetTitle.style.setProperty("--scroll-dur", `${dur.toFixed(1)}s`);
      sheetTitle.classList.add("is-scrolling");
    }
  });
}

function formatSec(s) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

function updateCounter() {
  trackCounter.textContent = tracks.length ? `${Math.max(currentIndex + 1, 1)} / ${tracks.length}` : "0 / 0";
  libCount.textContent = String(tracks.length);
  likedCount.textContent = String(likedSet.size);
}

function renderPlaylists() {
  playlistListEl.innerHTML = "";
  if (!playlists.length) {
    playlistListEl.innerHTML = `<div class="pl-item" style="cursor:default;opacity:0.65">No playlists yet</div>`;
    return;
  }
  playlists.forEach((pl) => {
    const item = document.createElement("div");
    item.className = `pl-item${activePlaylistId === pl.id ? " active" : ""}`;
    const nameEl = document.createElement("span");
    nameEl.className = "pl-name";
    nameEl.textContent = `${pl.name} (${pl.songs.length})`;
    nameEl.addEventListener("click", () => {
      activePlaylistId = pl.id;
      document.querySelectorAll(".nav-link").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      document.getElementById("tab-library").classList.add("active");
      renderPlaylists();
      renderLibrary();
    });
    const delBtn = document.createElement("button");
    delBtn.className = "pl-del";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      playlists = playlists.filter((p) => p.id !== pl.id);
      if (activePlaylistId === pl.id) activePlaylistId = null;
      writeJson(PLAYLISTS_KEY, playlists);
      renderPlaylists();
      renderLibrary();
    });
    item.append(nameEl, delBtn);
    playlistListEl.appendChild(item);
  });
}

function createPlaylist() {
  const name = (playlistNameInput.value || "").trim();
  if (!name) return;
  const newPl = { id: `pl_${Date.now()}`, name, songs: [] };
  playlists.push(newPl);
  activePlaylistId = newPl.id;
  writeJson(PLAYLISTS_KEY, playlists);
  playlistNameInput.value = "";
  playlistCreateRow.style.display = "none";
  renderPlaylists();
  renderLibrary();
}

newPlaylistBtn.addEventListener("click", () => {
  const open = playlistCreateRow.style.display !== "none";
  playlistCreateRow.style.display = open ? "none" : "flex";
  if (!open) setTimeout(() => playlistNameInput.focus(), 0);
});
savePlaylistBtn.addEventListener("click", createPlaylist);
playlistNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") createPlaylist();
  if (e.key === "Escape") playlistCreateRow.style.display = "none";
});

function toggleSongInPlaylist(rawName) {
  let targetPl = playlists.find((p) => p.id === activePlaylistId) || playlists[0];
  if (!targetPl) {
    targetPl = { id: `pl_${Date.now()}`, name: "My Mix", songs: [] };
    playlists.push(targetPl);
    activePlaylistId = targetPl.id;
  }
  if (targetPl.songs.includes(rawName)) {
    targetPl.songs = targetPl.songs.filter((s) => s !== rawName);
  } else {
    targetPl.songs.push(rawName);
  }
  writeJson(PLAYLISTS_KEY, playlists);
  renderPlaylists();
  renderAll();
}

function syncMediaSessionMetadata(track) {
  if (!("mediaSession" in navigator) || !window.MediaMetadata || !track) return;
  const title = displayTitle(track);
  const cover = getCoverForTrack(track);
  const artwork = [{ src: cover || "icons/Rockstar.jpg", sizes: "256x256", type: "image/jpeg" }];
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title,
      artist: "Rockstar",
      album: "PulseGlassMusic",
      artwork
    });
    navigator.mediaSession.playbackState = audio.paused ? "paused" : "playing";
  } catch {}
}

function syncMediaSessionPosition() {
  if (!("mediaSession" in navigator) || typeof navigator.mediaSession.setPositionState !== "function") return;
  try {
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const pos = Number.isFinite(audio.currentTime) && audio.currentTime >= 0 ? Math.min(audio.currentTime, dur || audio.currentTime) : 0;
    if (dur > 0) {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: audio.paused ? 0 : (audio.playbackRate || 1),
        position: pos
      });
    }
  } catch {}
}

function goPreviousTrack(forcePrev = false) {
  if (!tracks.length) return;
  if (forcePrev || audio.ended || audio.paused) {
    playTrack(currentIndex > 0 ? currentIndex - 1 : tracks.length - 1);
    return;
  }
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    syncMediaSessionPosition();
    return;
  }
  playTrack(currentIndex > 0 ? currentIndex - 1 : tracks.length - 1);
}

function goNextTrack() {
  if (!tracks.length) return;
  const next = isShuffle ? getNextIndex() : (currentIndex + 1) % tracks.length;
  if (next !== -1) playTrack(next);
}

function handleAirPodsMultiTap(fallbackAction) {
  const now = Date.now();
  if (now - lastMediaTapTime < 650) {
    mediaTapCount += 1;
  } else {
    mediaTapCount = 1;
  }
  lastMediaTapTime = now;
  clearTimeout(mediaTapTimer);
  mediaTapTimer = setTimeout(() => {
    const count = mediaTapCount;
    mediaTapCount = 0;
    if (count >= 3) goPreviousTrack(true);
    else if (count === 2) goNextTrack();
    else if (typeof fallbackAction === "function") fallbackAction();
  }, 280);
}

if ("mediaSession" in navigator) {
  try {
    navigator.mediaSession.setActionHandler("play", () => {
      initBeatAnalyser();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      if (!audio.src && tracks.length) {
        playTrack(0);
        return;
      }
      audio.play().catch(() => {});
    });
    navigator.mediaSession.setActionHandler("pause", () => audio.pause());
    navigator.mediaSession.setActionHandler("previoustrack", () => goPreviousTrack(true));
    navigator.mediaSession.setActionHandler("nexttrack", () => handleAirPodsMultiTap(() => goNextTrack()));
  } catch {}
}

function syncCoversForTrack(track) {
  const title = track ? displayTitle(track) : null;
  const src = getCoverForTrack(track);
  if (src) {
    playerCoverImg.src = src;
    playerCoverFrame.classList.add("has-img");
    sheetArtImg.src = src;
    sheetArtFrame.classList.add("has-img");
    ambientArtBg.src = src;
    document.body.classList.add("has-ambient-art");
    applyCoverColors(src, Math.max(currentIndex, 0));
  } else {
    playerCoverImg.removeAttribute("src");
    playerCoverFrame.classList.remove("has-img");
    playerCoverFallback.textContent = title ? title.slice(0, 1).toUpperCase() : "♪";
    sheetArtImg.removeAttribute("src");
    sheetArtFrame.classList.remove("has-img");
    sheetArtFallback.textContent = title ? title.slice(0, 1).toUpperCase() : "♪";
    ambientArtBg.removeAttribute("src");
    document.body.classList.remove("has-ambient-art");
    applyCoverColors(null, Math.max(currentIndex, 0));
  }
  if (title && sheetTitle) {
    sheetTitle.textContent = title;
    updateTitleMarquee();
  }
  syncMediaSessionMetadata(track);
}

function syncNowLike() {
  const cur = tracks[currentIndex];
  if (!cur) {
    nowLikeBtn.textContent = "♡";
    nowLikeBtn.classList.remove("liked");
    return;
  }
  const active = likedSet.has(displayTitle(cur));
  nowLikeBtn.textContent = active ? "♥" : "♡";
  nowLikeBtn.classList.toggle("liked", active);
}

function toggleLike(title) {
  if (!title) return;
  if (likedSet.has(title)) likedSet.delete(title);
  else likedSet.add(title);
  writeJson(LIKES_KEY, [...likedSet]);
  syncNowLike();
  renderAll();
}

function requestCoverForTrack(track) {
  if (!track) return;
  pendingCoverTrack = track;
  coverInput.value = "";
  coverInput.click();
}

coverInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  const targetTrack = pendingCoverTrack || tracks[currentIndex];
  pendingCoverTrack = null;
  if (!file || !targetTrack) return;

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 256;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      saveCoverEntry(targetTrack.rawName, dataUrl);
      saveCoverEntry(displayTitle(targetTrack), dataUrl);
      if (tracks[currentIndex] === targetTrack) syncCoversForTrack(targetTrack);
      renderAll();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

function commitRename(track, newName) {
  const cleaned = (newName || "").trim();
  const oldDisp = displayTitle(track);
  if (cleaned && cleaned !== track.rawName) customTitles[track.rawName] = cleaned;
  else delete customTitles[track.rawName];

  const finalDisp = displayTitle(track);
  if (likedSet.has(oldDisp) && oldDisp !== finalDisp) {
    likedSet.delete(oldDisp);
    likedSet.add(finalDisp);
    writeJson(LIKES_KEY, [...likedSet]);
  }
  const existingCover = customCovers[oldDisp] || customCovers[track.rawName];
  if (existingCover) {
    customCovers[finalDisp] = existingCover;
    customCovers[track.rawName] = existingCover;
    writeJson(COVERS_KEY, customCovers);
  }
  writeJson(TITLES_KEY, customTitles);
  editingTitle = null;
  if (tracks[currentIndex] === track) {
    nowTitle.textContent = finalDisp;
    syncCoversForTrack(track);
  }
  renderAll();
}

function resetLoopAB() {
  loopA = null;
  loopB = null;
  abLoopBtn.classList.remove("active");
  abLoopBtn.textContent = "A-B";
}

function playTrack(index) {
  if (index < 0 || index >= tracks.length) return;
  initBeatAnalyser();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

  currentIndex = index;
  countedCurrentPlay = false;
  resetLoopAB();

  const track = tracks[index];
  const title = displayTitle(track);

  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = URL.createObjectURL(track.file);
  audio.src = currentUrl;
  audio.playbackRate = speeds[speedIdx];

  const subText = `${playCounts[track.rawName] || 0} plays · ${track.file.name}`;
  nowTitle.textContent = title;
  nowSub.textContent = subText;
  if (sheetSub) sheetSub.textContent = subText;
  syncCoversForTrack(track);
  syncNowLike();
  updateCounter();
  renderAll();

  audio.play().catch(() => {});
}

function getNextIndex() {
  if (!tracks.length) return -1;
  if (isShuffle && tracks.length > 1) {
    let rand = currentIndex;
    while (rand === currentIndex) rand = Math.floor(Math.random() * tracks.length);
    return rand;
  }
  if (currentIndex + 1 < tracks.length) return currentIndex + 1;
  return repeatMode === "all" ? 0 : -1;
}

function seekFromClientX(el, clientX) {
  if (!audio.duration) return;
  const rect = el.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  audio.currentTime = ratio * audio.duration;
  updateTimeLabels();
  syncMediaSessionPosition();
}

function updateTimeLabels() {
  if (!audio.duration) return;
  const cur = audio.currentTime || 0;
  const rem = Math.max(0, audio.duration - cur);
  curTime.textContent = formatSec(cur);
  remTime.textContent = `-${formatSec(rem)}`;
  if (sheetCur) sheetCur.textContent = formatSec(cur);
  if (sheetRem) sheetRem.textContent = `-${formatSec(rem)}`;
}

beatScrubber.addEventListener("pointerdown", (e) => {
  isScrubbing = true;
  beatScrubber.setPointerCapture(e.pointerId);
  seekFromClientX(beatScrubber, e.clientX);
});
beatScrubber.addEventListener("pointermove", (e) => {
  if (isScrubbing) seekFromClientX(beatScrubber, e.clientX);
});
beatScrubber.addEventListener("pointerup", () => { isScrubbing = false; });

if (sheetTrack) {
  sheetTrack.addEventListener("pointerdown", (e) => {
    isSheetScrubbing = true;
    sheetTrack.setPointerCapture(e.pointerId);
    seekFromClientX(sheetTrack, e.clientX);
  });
  sheetTrack.addEventListener("pointermove", (e) => {
    if (isSheetScrubbing) seekFromClientX(sheetTrack, e.clientX);
  });
  sheetTrack.addEventListener("pointerup", () => { isSheetScrubbing = false; });
}

function syncSpotlightModes() {
  if (sheetShuffleBtn) sheetShuffleBtn.classList.toggle("active", isShuffle);
  if (sheetRepeatBtn) {
    sheetRepeatBtn.classList.toggle("active", repeatMode !== "off");
    sheetRepeatBtn.classList.toggle("repeat-one", repeatMode === "one");
  }
}

function openSpotlight() {
  if (!tracks[currentIndex] || !nowSheet) return;
  syncSpotlightModes();
  nowSheet.classList.add("open");
  nowSheet.setAttribute("aria-hidden", "false");
  resizeBeatCanvas();
  updateTitleMarquee();
}

nowTitle.addEventListener("click", openSpotlight);
openSheetZone.addEventListener("click", (e) => {
  if (e.target.closest("#nowLikeBtn") || e.target.closest("#playerCoverFrame")) return;
  if (window.innerWidth <= 860) openSpotlight();
});
if (closeSheetBtn) {
  closeSheetBtn.addEventListener("click", () => {
    nowSheet.classList.remove("open");
    nowSheet.setAttribute("aria-hidden", "true");
  });
}
if (nowSheet) {
  nowSheet.addEventListener("click", (e) => {
    if (
      e.target.closest("#sheetArtFrame") ||
      e.target.closest("#sheetPlayBtn") ||
      e.target.closest("#sheetPrevBtn") ||
      e.target.closest("#sheetNextBtn") ||
      e.target.closest("#sheetShuffleBtn") ||
      e.target.closest("#sheetRepeatBtn") ||
      e.target.closest("#sheetTrack")
    ) return;
    nowSheet.classList.remove("open");
    nowSheet.setAttribute("aria-hidden", "true");
  });
}
if (sheetPrevBtn) sheetPrevBtn.addEventListener("click", () => prevBtn.click());
if (sheetNextBtn) sheetNextBtn.addEventListener("click", () => nextBtn.click());
if (sheetPlayBtn) sheetPlayBtn.addEventListener("click", () => playBtn.click());
if (sheetShuffleBtn) sheetShuffleBtn.addEventListener("click", (e) => { e.stopPropagation(); shuffleBtn.click(); syncSpotlightModes(); });
if (sheetRepeatBtn) sheetRepeatBtn.addEventListener("click", (e) => { e.stopPropagation(); repeatBtn.click(); syncSpotlightModes(); });

function resizeBeatCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = beatScrubber.clientWidth || 300;
  beatCanvas.width = Math.floor(w * dpr);
  beatCanvas.height = Math.floor(28 * dpr);
  if (sheetTrack && sheetBeatCanvas) {
    const sw = sheetTrack.clientWidth || 360;
    sheetBeatCanvas.width = Math.floor(sw * dpr);
    sheetBeatCanvas.height = Math.floor(32 * dpr);
  }
}

window.addEventListener("resize", () => {
  resizeBeatCanvas();
  updateTitleMarquee();
});
resizeBeatCanvas();

function renderWaveformOnCanvas(canvasEl, thumbEl, w, h, progress, playing, nowSec) {
  if (!canvasEl || w <= 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const ctx = canvasEl.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const midY = h / 2;
  const barStep = 5;
  const barW = 2.4;
  const count = Math.max(14, Math.floor(w / barStep));

  for (let i = 0; i < count; i++) {
    const normX = i / Math.max(1, count - 1);
    const x = normX * w;
    const wave =
      0.32 +
      0.24 * Math.sin(i * 0.55 + nowSec * 0.0045) +
      0.18 * Math.cos(i * 0.28 - nowSec * 0.003);
    const freqBin = freqData && playing ? freqData[i % freqData.length] / 255 : 0;
    const amp = playing
      ? Math.max(3, (wave * 0.45 + freqBin * 0.75 + smoothEnergy * 0.35) * (h * 0.44))
      : Math.max(2.5, wave * 5);

    ctx.fillStyle = normX <= progress ? "#22c55e" : "rgba(255, 255, 255, 0.16)";
    const topY = midY - amp;
    const fullH = amp * 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x - barW / 2, topY, barW, fullH, 2);
    else ctx.rect(x - barW / 2, topY, barW, fullH);
    ctx.fill();
  }

  if (thumbEl) thumbEl.style.left = `${progress * 100}%`;
  ctx.restore();
}

function drawBeatTimeline(nowSec) {
  requestAnimationFrame(drawBeatTimeline);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = beatCanvas.width / dpr;
  const h = beatCanvas.height / dpr;
  const playing = !audio.paused && audio.duration > 0;
  let rawEnergy = 0;

  if (playing && analyser && freqData) {
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    const lowBins = Math.min(16, freqData.length);
    for (let i = 0; i < lowBins; i++) sum += freqData[i];
    rawEnergy = Math.min(1, (sum / (lowBins * 255)) * 1.65);
  } else if (playing) {
    rawEnergy = 0.25 + 0.2 * Math.sin(nowSec * 0.008);
  }

  smoothEnergy += (rawEnergy - smoothEnergy) * (rawEnergy > smoothEnergy ? 0.35 : 0.12);
  document.documentElement.style.setProperty("--beat-scale", String(1 + smoothEnergy * 0.45));

  const progress = audio.duration ? Math.max(0, Math.min(1, audio.currentTime / audio.duration)) : 0;
  renderWaveformOnCanvas(beatCanvas, beatThumb, w, h, progress, playing, nowSec);
  if (sheetBeatCanvas && nowSheet && nowSheet.classList.contains("open")) {
    renderWaveformOnCanvas(sheetBeatCanvas, sheetThumb, sheetBeatCanvas.width / dpr, sheetBeatCanvas.height / dpr, progress, playing, nowSec);
  }
}
requestAnimationFrame(drawBeatTimeline);

function buildRow(item, index, isPlayingRow) {
  const disp = displayTitle(item);
  const liked = likedSet.has(disp);
  const thumb = getCoverForTrack(item);
  const plays = playCounts[item.rawName] || 0;
  const activePl = playlists.find((p) => p.id === activePlaylistId) || playlists[0];
  const inPl = !!(activePl && activePl.songs.includes(item.rawName));

  const row = document.createElement("div");
  row.className = `song-row${isPlayingRow ? " active" : ""}`;

  const idxEl = document.createElement("span");
  idxEl.className = "song-idx";
  idxEl.textContent = isPlayingRow && !audio.paused ? "❚❚" : String(index + 1);
  idxEl.addEventListener("click", () => {
    const libIdx = tracks.indexOf(item);
    if (libIdx !== -1) playTrack(libIdx);
  });

  const titleWrap = document.createElement("div");
  titleWrap.className = "song-title-wrap";
  if (editingTitle === item.rawName) {
    const inp = document.createElement("input");
    inp.className = "rename-input";
    inp.value = disp;
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commitRename(item, inp.value);
      if (e.key === "Escape") { editingTitle = null; renderAll(); }
    });
    inp.addEventListener("blur", () => commitRename(item, inp.value));
    titleWrap.appendChild(inp);
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  } else {
    const tEl = document.createElement("span");
    tEl.className = "song-title";
    tEl.textContent = disp;
    tEl.title = disp;
    tEl.addEventListener("click", () => {
      const libIdx = tracks.indexOf(item);
      if (libIdx !== -1) playTrack(libIdx);
    });
    titleWrap.appendChild(tEl);
  }

  const playsEl = document.createElement("span");
  playsEl.className = "song-plays";
  playsEl.textContent = `${plays}×`;

  const thumbEl = document.createElement("img");
  thumbEl.className = "row-thumb";
  thumbEl.alt = "";
  if (thumb) thumbEl.src = thumb;
  else thumbEl.style.opacity = "0.22";
  thumbEl.addEventListener("click", (e) => { e.stopPropagation(); requestCoverForTrack(item); });

  const editBtn = document.createElement("button");
  editBtn.className = "icon-action";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", (e) => { e.stopPropagation(); editingTitle = item.rawName; renderAll(); });

  const plBtn = document.createElement("button");
  plBtn.className = `icon-action${inPl ? " in-pl" : ""}`;
  plBtn.textContent = inPl ? "In List" : "+ List";
  plBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleSongInPlaylist(item.rawName); });

  const heartBtn = document.createElement("button");
  heartBtn.className = `icon-action heart${liked ? " liked" : ""}`;
  heartBtn.textContent = liked ? "♥" : "♡";
  heartBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleLike(disp); });

  row.append(idxEl, titleWrap, playsEl, thumbEl, editBtn, plBtn, heartBtn);
  return row;
}

function getFilteredLibraryTracks() {
  const q = (filterInput.value || "").trim().toLowerCase();
  let base = tracks;
  if (activePlaylistId) {
    const pl = playlists.find((p) => p.id === activePlaylistId);
    if (pl) {
      const set = new Set(pl.songs);
      base = tracks.filter((t) => set.has(t.rawName));
    }
  }
  return base.filter((t) => !q || displayTitle(t).toLowerCase().includes(q));
}

function renderLibrary() {
  const matches = getFilteredLibraryTracks();
  const activePl = playlists.find((p) => p.id === activePlaylistId);
  viewHeading.textContent = activePl ? activePl.name : "Library";
  playViewBtn.style.display = activePl && matches.length ? "inline-flex" : "none";
  libraryMeta.textContent = matches.length
    ? `${matches.length} ${matches.length === 1 ? "song" : "songs"}${activePl ? ` in ${activePl.name}` : ""}`
    : "Drop your tracks in";

  libraryList.innerHTML = "";
  if (!matches.length) {
    libraryList.innerHTML = `<div class="empty-msg">${tracks.length ? "No songs in this view" : "Click + Add Songs to load audio"}</div>`;
    return;
  }
  matches.forEach((track, i) => {
    libraryList.appendChild(buildRow(track, i, tracks.indexOf(track) === currentIndex));
  });
}

function renderLiked() {
  likedList.innerHTML = "";
  const likedTracks = tracks.filter((t) => likedSet.has(displayTitle(t)));
  if (!likedTracks.length) {
    likedList.innerHTML = `<div class="empty-msg">${likedSet.size ? "Load your audio files to play liked songs" : "No liked songs yet"}</div>`;
    return;
  }
  likedTracks.forEach((track, i) => {
    likedList.appendChild(buildRow(track, i, tracks.indexOf(track) === currentIndex));
  });
}

function renderAll() {
  updateCounter();
  renderPlaylists();
  renderLibrary();
  renderLiked();
}

document.querySelectorAll(".nav-link").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    if (tab === "library") {
      activePlaylistId = null;
      renderPlaylists();
      renderLibrary();
    }
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    document.getElementById(`tab-${tab}`).classList.add("active");
  });
});

playViewBtn.addEventListener("click", () => {
  const matches = getFilteredLibraryTracks();
  if (!matches.length) return;
  const idx = tracks.indexOf(matches[0]);
  if (idx !== -1) playTrack(idx);
});

fileInput.addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  const start = tracks.length;
  const added = files.map((file) => ({ file, rawName: rawTitle(file.name) }));
  tracks.push(...added);
  renderAll();
  persistTracksToDb(added);
  if (currentIndex === -1) playTrack(start);
  e.target.value = "";
});

clearSavedBtn.addEventListener("click", () => {
  audio.pause();
  audio.removeAttribute("src");
  tracks = [];
  currentIndex = -1;
  customCovers = {};
  writeJson(COVERS_KEY, customCovers);
  clearSavedTracksDb();
  nowTitle.textContent = "Nothing playing";
  nowSub.textContent = "Add songs to start";
  syncCoversForTrack(null);
  renderAll();
});

filterInput.addEventListener("input", renderLibrary);

playLikedBtn.addEventListener("click", () => {
  const idx = tracks.findIndex((t) => likedSet.has(displayTitle(t)));
  if (idx !== -1) playTrack(idx);
});

nowLikeBtn.addEventListener("click", () => {
  const cur = tracks[currentIndex];
  if (cur) toggleLike(displayTitle(cur));
});

nowCoverBtn.addEventListener("click", () => {
  const cur = tracks[currentIndex];
  if (cur) requestCoverForTrack(cur);
});

playerCoverFrame.addEventListener("click", (e) => {
  e.stopPropagation();
  const cur = tracks[currentIndex];
  if (cur) requestCoverForTrack(cur);
});

abLoopBtn.addEventListener("click", () => {
  if (!audio.duration) return;
  if (loopA === null) {
    loopA = audio.currentTime;
    abLoopBtn.classList.add("active");
    abLoopBtn.textContent = "A→B?";
  } else if (loopB === null) {
    loopB = Math.max(loopA + 0.5, audio.currentTime);
    abLoopBtn.textContent = "A-B";
  } else {
    resetLoopAB();
  }
});

speedBtn.addEventListener("click", () => {
  speedIdx = (speedIdx + 1) % speeds.length;
  const rate = speeds[speedIdx];
  audio.playbackRate = rate;
  speedBtn.textContent = `${rate}x`;
  speedBtn.classList.toggle("active", rate !== 1);
});

shuffleBtn.addEventListener("click", () => {
  isShuffle = !isShuffle;
  shuffleBtn.classList.toggle("active", isShuffle);
  syncSpotlightModes();
});

repeatBtn.addEventListener("click", () => {
  if (repeatMode === "off") repeatMode = "all";
  else if (repeatMode === "all") repeatMode = "one";
  else repeatMode = "off";
  repeatBtn.classList.toggle("active", repeatMode !== "off");
  repeatBtn.classList.toggle("repeat-one", repeatMode === "one");
  syncSpotlightModes();
});

playBtn.addEventListener("click", () => {
  initBeatAnalyser();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  if (!audio.src && tracks.length) {
    playTrack(0);
    return;
  }
  if (!audio.src) return;
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
});

prevBtn.addEventListener("click", () => goPreviousTrack(false));
nextBtn.addEventListener("click", () => goNextTrack());

audio.addEventListener("play", () => {
  document.body.classList.add("is-playing");
  playIcon.style.display = "none";
  pauseIcon.style.display = "block";
  if (sheetPlayBtn) sheetPlayBtn.textContent = "❚❚";

  const cur = tracks[currentIndex];
  if (cur && !countedCurrentPlay) {
    countedCurrentPlay = true;
    playCounts[cur.rawName] = (playCounts[cur.rawName] || 0) + 1;
    writeJson(PLAYS_KEY, playCounts);
    const subText = `${playCounts[cur.rawName]} plays · ${cur.file.name}`;
    nowSub.textContent = subText;
    if (sheetSub) sheetSub.textContent = subText;
  }
  syncMediaSessionMetadata(cur);
  syncMediaSessionPosition();
  renderAll();
});

audio.addEventListener("pause", () => {
  document.body.classList.remove("is-playing");
  playIcon.style.display = "block";
  pauseIcon.style.display = "none";
  if (sheetPlayBtn) sheetPlayBtn.textContent = "▶";
  syncMediaSessionMetadata(tracks[currentIndex]);
  syncMediaSessionPosition();
  renderAll();
});

audio.addEventListener("loadedmetadata", () => {
  updateTimeLabels();
  syncMediaSessionPosition();
});

audio.addEventListener("timeupdate", () => {
  syncMediaSessionPosition();
  if (!audio.duration) return;
  if (loopA !== null && loopB !== null && audio.currentTime >= loopB) audio.currentTime = loopA;
  if (!isScrubbing && !isSheetScrubbing) updateTimeLabels();
});

audio.addEventListener("ended", () => {
  syncMediaSessionMetadata(tracks[currentIndex]);
  syncMediaSessionPosition();
  if (repeatMode === "one") {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }
  const next = getNextIndex();
  if (next !== -1) playTrack(next);
});

renderAll();
loadSavedCoversFromDb().then((dbCovers) => {
  customCovers = { ...dbCovers, ...customCovers };
  renderAll();
});
loadSavedTracksFromDb().then((saved) => {
  if (!saved.length) return;
  tracks = saved;
  currentIndex = 0;
  const title = displayTitle(tracks[0]);
  nowTitle.textContent = title;
  nowSub.textContent = `${playCounts[tracks[0].rawName] || 0} plays · ${tracks[0].file.name}`;
  if (sheetSub) sheetSub.textContent = nowSub.textContent;
  syncCoversForTrack(tracks[0]);
  syncNowLike();
  renderAll();
});

/* === CLEAN MOBILE TABS, COMPLETION STATS & LIBRARY EXPORT/IMPORT === */
(function () {
  const STATS_KEY = "pulseglass_completion_stats_v1";
  let stats = { totalPlays: 0, totalMinutes: 0, tracks: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
    if (parsed && typeof parsed === "object") {
      stats = Object.assign({ totalPlays: 0, totalMinutes: 0, tracks: {} }, parsed);
    }
  } catch {}

  function saveStats() {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
  }

  function fmtMin(m) {
    return `${(Math.round(m * 10) / 10).toFixed(1)} min`;
  }

  function renderStats() {
    const anchor = document.querySelector(".library-top") || document.querySelector(".view-header") || document.querySelector("main");
    if (!anchor) return;
    let bar = document.getElementById("pulseStatsBanner");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "pulseStatsBanner";
      bar.className = "stats-summary-strip";
      anchor.insertAdjacentElement("afterend", bar);
    }
    bar.innerHTML = `<strong>Stats</strong><span>Plays: <b>${stats.totalPlays}</b></span><span>Time Listened: <b>${fmtMin(stats.totalMinutes)}</b></span>`;
  }

  function renderSyncButtons() {
    const statsBar = document.getElementById("pulseStatsBanner");
    if (!statsBar || document.getElementById("pulseSyncToolbar")) return;
    const wrap = document.createElement("div");
    wrap.id = "pulseSyncToolbar";
    wrap.className = "sync-toolbar";

    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "sync-btn";
    exportBtn.textContent = "Export Library (PC -> Phone)";
    exportBtn.addEventListener("click", () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        stats,
        localStorageDump: Object.keys(localStorage).reduce((acc, k) => {
          acc[k] = localStorage.getItem(k);
          return acc;
        }, {})
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pulseglass-library-backup.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "sync-btn";
    importBtn.textContent = "Import Library JSON";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.style.display = "none";

    importBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.localStorageDump && typeof data.localStorageDump === "object") {
          Object.entries(data.localStorageDump).forEach(([k, v]) => {
            if (typeof v === "string") localStorage.setItem(k, v);
          });
        }
        if (data.stats && typeof data.stats === "object") {
          stats = Object.assign({ totalPlays: 0, totalMinutes: 0, tracks: {} }, data.stats);
          saveStats();
        }
        location.reload();
      } catch {}
    });

    wrap.appendChild(exportBtn);
    wrap.appendChild(importBtn);
    wrap.appendChild(fileInput);
    statsBar.insertAdjacentElement("afterend", wrap);
  }

  function setupMobileTabs() {
    if (window.innerWidth > 860 || document.getElementById("pulseMobileTabs")) return;
    const header = document.querySelector("header") || document.querySelector(".brand-row") || document.body.firstElementChild;
    if (!header) return;

    const tabs = document.createElement("div");
    tabs.id = "pulseMobileTabs";
    tabs.className = "mobile-tabs-bar";

    const sections = [
      { id: "library", label: "Library" },
      { id: "playlists", label: "Playlists & Vibe" },
      { id: "stats", label: "Stats & Sync" }
    ];

    const playlistBox = document.querySelector(".playlists-box, .atmosphere-box, .panel-card");
    const statsBar = document.getElementById("pulseStatsBanner");
    const syncBar = document.getElementById("pulseSyncToolbar");

    function applyTab(tabId) {
      tabs.querySelectorAll(".mobile-tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
      if (playlistBox) playlistBox.classList.toggle("mobile-section-hidden", tabId !== "playlists");
      const showStats = tabId === "stats";
      if (statsBar) statsBar.classList.toggle("mobile-section-hidden", !showStats);
      if (syncBar) syncBar.classList.toggle("mobile-section-hidden", !showStats);
    }

    sections.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mobile-tab-btn" + (i === 0 ? " active" : "");
      btn.dataset.tab = s.id;
      btn.textContent = s.label;
      btn.addEventListener("click", () => applyTab(s.id));
      tabs.appendChild(btn);
    });

    header.insertAdjacentElement("afterend", tabs);
    applyTab("library");
  }

  function attachPlayButtonsOnce() {
    document.querySelectorAll(".song-row, .track-row, tr[data-song-id], .library-item").forEach((row, idx) => {
      const cell = row.querySelector(".song-index, .track-index, td:first-child, .row-num") || row.firstElementChild;
      if (!cell || cell.querySelector(".row-play-btn")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "row-play-btn";
      btn.textContent = "▶";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = row.querySelector(".song-title, .track-title, button") || row;
        target.click();
      });
      cell.innerHTML = "";
      cell.appendChild(btn);
    });
  }

  let listenedSec = 0;
  let lastTs = null;
  let doneThisRun = false;

  function hookAudioOnce() {
    const audio = document.querySelector("audio");
    if (!audio || audio.dataset.pulseCleanHook) return;
    audio.dataset.pulseCleanHook = "1";

    audio.addEventListener("play", () => {
      lastTs = performance.now();
    });
    audio.addEventListener("timeupdate", () => {
      const now = performance.now();
      if (!audio.paused && !audio.ended && lastTs !== null) {
        listenedSec += Math.min((now - lastTs) / 1000, 2);
      }
      lastTs = now;
    });
    audio.addEventListener("ended", () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : listenedSec;
      if (!doneThisRun && dur > 0 && (listenedSec / dur >= 0.8 || dur - audio.currentTime <= 1.5)) {
        doneThisRun = true;
        stats.totalPlays += 1;
        stats.totalMinutes += dur / 60;
        saveStats();
        renderStats();
      }
      listenedSec = 0;
      doneThisRun = false;
      lastTs = null;
    });
    audio.addEventListener("loadstart", () => {
      listenedSec = 0;
      doneThisRun = false;
      lastTs = null;
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    renderStats();
    renderSyncButtons();
    setupMobileTabs();
    attachPlayButtonsOnce();
    hookAudioOnce();
    setInterval(() => {
      attachPlayButtonsOnce();
      hookAudioOnce();
    }, 1500);
  });
})();