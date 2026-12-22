import { BouquetAsciiEngine } from "./hero_engine.js";

const canvas = document.getElementById("webgl-canvas");
const bgMusic = document.getElementById("bg-music");
const audioHint = document.getElementById("audio-hint");
const fpsBadge = document.getElementById("fps-badge");
const hud = document.getElementById("hud");
const btnReplay = document.getElementById("btn-replay");
const btnAscii = document.getElementById("btn-ascii");
const btnMusic = document.getElementById("btn-music");
const btnFullscreen = document.getElementById("btn-fullscreen");
const btnPause = document.getElementById("btn-pause");
const btnHideHud = document.getElementById("btn-hide-hud");
const showHudBtn = document.getElementById("show-hud-btn");

const engine = new BouquetAsciiEngine(canvas, ({ fps, ms, cols, asciiOn, shadowSamples }) => {
  fpsBadge.textContent = `FPS: ${fps} (${ms}ms) | ${cols} cols | BVH: ${shadowSamples}x | ${asciiOn ? "ASCII" : "3D RAW"}`;
});

function handleToggleAscii() {
  const on = engine.toggleAscii();
  btnAscii.textContent = `🔤 ASCII: ${on ? "ON" : "OFF"} (A)`;
  btnAscii.classList.toggle("primary", on);
}

function handleToggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

document.addEventListener("fullscreenchange", () => {
  btnFullscreen.textContent = document.fullscreenElement ? "⛶ Exit Fullscreen" : "⛶ Fullscreen";
  engine.resize();
});

// Background music setup (soft 20% volume, gentle fade-in from 0.06 & 3s fade-out at loop boundary)
const TARGET_VOLUME = 0.20;
const MIN_FADE_VOL = 0.06;
const FADE_IN_SEC = 2.5;
const FADE_OUT_SEC = 3.0;

bgMusic.loop = true;
bgMusic.volume = MIN_FADE_VOL;
let musicWanted = true;

function updateMusicBtn(on) {
  btnMusic.textContent = on ? "🎵 Music: ON" : "🔇 Music: OFF";
  btnMusic.classList.toggle("primary", on);
}

function tryStartMusic() {
  if (!musicWanted) return;
  if (!bgMusic.paused) {
    audioHint.classList.add("hidden");
    return;
  }
  bgMusic
    .play()
    .then(() => {
      audioHint.classList.add("hidden");
      updateMusicBtn(true);
    })
    .catch(() => {
      // Browser blocked unmuted autoplay until first user gesture
      audioHint.classList.remove("hidden");
    });
}

// Start on load if browser permits, otherwise show subtle tap hint & unlock on first gesture
updateMusicBtn(true);
tryStartMusic();
window.addEventListener("pointerdown", tryStartMusic);
window.addEventListener("keydown", tryStartMusic);
audioHint.addEventListener("click", tryStartMusic);

function handleToggleMusic() {
  if (musicWanted && bgMusic.paused) {
    tryStartMusic();
    return;
  }
  if (musicWanted) {
    musicWanted = false;
    bgMusic.pause();
    audioHint.classList.add("hidden");
    updateMusicBtn(false);
  } else {
    musicWanted = true;
    bgMusic.volume = MIN_FADE_VOL;
    tryStartMusic();
    updateMusicBtn(true);
  }
}

function updateMusicFade() {
  if (!musicWanted || bgMusic.paused) return;
  const dur = bgMusic.duration;
  const t = bgMusic.currentTime;
  if (!Number.isFinite(dur) || dur <= 0) {
    bgMusic.volume = TARGET_VOLUME;
    return;
  }

  let vol = TARGET_VOLUME;
  if (t < FADE_IN_SEC) {
    const f = t / FADE_IN_SEC;
    vol = MIN_FADE_VOL + (TARGET_VOLUME - MIN_FADE_VOL) * f;
  } else if (t > dur - FADE_OUT_SEC) {
    const f = Math.max(0, (dur - t) / FADE_OUT_SEC);
    vol = MIN_FADE_VOL + (TARGET_VOLUME - MIN_FADE_VOL) * f;
  }
  bgMusic.volume = Math.max(0, Math.min(1, vol));
}

btnReplay.addEventListener("click", () => engine.replayGrowth());
btnAscii.addEventListener("click", handleToggleAscii);
btnMusic.addEventListener("click", handleToggleMusic);
btnFullscreen.addEventListener("click", handleToggleFullscreen);

btnPause.addEventListener("click", () => {
  engine.paused = !engine.paused;
  btnPause.textContent = engine.paused ? "▶ Play" : "⏸ Pause";
});

function toggleHud(hide) {
  hud.classList.toggle("hidden", hide);
  showHudBtn.classList.toggle("hidden", !hide);
}
btnHideHud.addEventListener("click", () => toggleHud(true));
showHudBtn.addEventListener("click", () => toggleHud(false));

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a") handleToggleAscii();
  else if (k === "m") handleToggleMusic();
  else if (k === "f") handleToggleFullscreen();
  else if (k === "h") toggleHud(!hud.classList.contains("hidden"));
});

let lastPtrX = 0;
function onPointer(clientX, clientY) {
  const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ny = -((clientY / Math.max(1, window.innerHeight)) * 2 - 1);
  const vx = (nx - lastPtrX) * 18;
  lastPtrX = nx;
  engine.setPointer(nx, ny, vx);
}

window.addEventListener("pointermove", (e) => onPointer(e.clientX, e.clientY));
window.addEventListener("touchmove", (e) => {
  if (e.touches.length > 0) onPointer(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: true });

window.addEventListener("resize", () => engine.resize());

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateMusicFade();
  engine.step(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
