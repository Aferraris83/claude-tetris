"use strict";

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  "#4dd0e1", // I - cyan
  "#ffd54f", // O - yellow
  "#ba68c8", // T - purple
  "#81c784", // S - green
  "#e57373", // Z - red
  "#82b1ff", // J - azul pálido
  "#ffb74d", // L - orange
];

// Paleta con más contraste para el tema claro (mismo orden de índices).
const COLORS_LIGHT = [
  null,
  "#00acc1", // I
  "#f9a825", // O
  "#8e24aa", // T
  "#43a047", // S
  "#e53935", // Z
  "#1e66f5", // J
  "#fb8c00", // L
];

const THEME_KEY = "tetris-theme";
const THEMES = {
  dark: {
    colors: COLORS,
    grid: "#22222e",
    highlight: "rgba(255,255,255,0.12)",
  },
  light: {
    colors: COLORS_LIGHT,
    grid: "#e1e3ec",
    highlight: "rgba(255,255,255,0.35)",
  },
};
let theme = "dark";

const PIECES = [
  null,
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const nextCanvas = document.getElementById("next-canvas");
const nextCtx = nextCanvas.getContext("2d");
const scoreEl = document.getElementById("score");
const linesEl = document.getElementById("lines");
const levelEl = document.getElementById("level");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayScore = document.getElementById("overlay-score");
const restartBtn = document.getElementById("restart-btn");
const themeBtn = document.getElementById("theme-toggle");
const themeLabel = document.getElementById("theme-label");

// ---- Menú de pausa ----
const START_LEVEL_KEY = "tetris-start-level";
const MIN_START_LEVEL = 1;
const MAX_START_LEVEL = 10;
const RESUME_GUARD_MS = 150; // ventana tras cerrar el menú en la que se ignoran teclas
const pauseMenu = document.getElementById("pause-menu");
const pauseResumeBtn = document.getElementById("pause-resume");
const pauseRestartBtn = document.getElementById("pause-restart");
const pauseControlsBtn = document.getElementById("pause-controls-toggle");
const pauseControlsList = document.getElementById("pause-controls");
const pauseLevelSelect = document.getElementById("pause-level");
const pauseMenuItems = [
  pauseResumeBtn,
  pauseRestartBtn,
  pauseControlsBtn,
  pauseLevelSelect,
];
let startLevel = MIN_START_LEVEL; // preferencia para la próxima partida
let gameStartLevel = MIN_START_LEVEL; // nivel con el que empezó la partida actual
let inputGuardUntil = 0;
let skipRepeats = false;

let board,
  current,
  next,
  score,
  lines,
  level,
  paused,
  gameOver,
  lastTime,
  dropAccum,
  dropInterval,
  animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map((row) => [...row]);
  return {
    type,
    shape,
    x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
    y: 0,
  };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length,
    cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every((v) => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    // El nivel nunca baja del inicial de la partida: +1 cada 10 líneas.
    level = gameStartLevel + Math.floor(lines / 10);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = THEMES[theme].colors[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = THEMES[theme].highlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = THEMES[theme].grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = "GAME OVER";
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove("hidden");
}

function togglePause() {
  if (gameOver) return;
  if (paused) closePauseMenu();
  else openPauseMenu();
}

function openPauseMenu() {
  paused = true;
  cancelAnimationFrame(animId);
  pauseMenu.classList.remove("hidden");
  pauseResumeBtn.focus();
}

function closePauseMenu() {
  paused = false;
  hidePauseMenu();
  armInputGuard();
  lastTime = performance.now();
  loop(lastTime);
}

function hidePauseMenu() {
  pauseMenu.classList.add("hidden");
  // Un control con foco se activaría con Espacio/Enter al volver al juego.
  if (document.activeElement && document.activeElement !== document.body)
    document.activeElement.blur();
}

// Tras cerrar el menú se ignoran las teclas durante una ventana breve y las
// repeticiones automáticas de teclas que siguieran pulsadas, hasta la
// siguiente pulsación nueva.
function armInputGuard() {
  inputGuardUntil = performance.now() + RESUME_GUARD_MS;
  skipRepeats = true;
}

function toggleControlsList() {
  const open = pauseControlsList.classList.toggle("hidden") === false;
  pauseControlsBtn.setAttribute("aria-expanded", String(open));
  pauseControlsBtn.textContent = open ? "Ocultar controles" : "Ver controles";
}

function restartFromMenu() {
  init(); // también oculta el menú y pone paused = false
  hidePauseMenu();
  armInputGuard();
}

function clampLevel(n) {
  return Math.min(MAX_START_LEVEL, Math.max(MIN_START_LEVEL, n));
}

function loadStartLevel() {
  try {
    const n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
    return Number.isNaN(n) ? MIN_START_LEVEL : clampLevel(n);
  } catch (e) {
    return MIN_START_LEVEL;
  }
}

function setStartLevel(n) {
  startLevel = clampLevel(n);
  pauseLevelSelect.value = String(startLevel);
  try {
    localStorage.setItem(START_LEVEL_KEY, String(startLevel));
  } catch (e) {
    /* sin almacenamiento */
  }
}

// Navegación del menú con teclado; el resto de teclas quedan bloqueadas.
function handlePauseMenuKey(e) {
  // Atajos del navegador (recargar, buscar, zoom…) siguen funcionando.
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const idx = pauseMenuItems.indexOf(document.activeElement);
  switch (e.code) {
    case "ArrowUp":
    case "ArrowDown": {
      e.preventDefault();
      const step = e.code === "ArrowDown" ? 1 : -1;
      const n = pauseMenuItems.length;
      const from = idx === -1 ? (step === 1 ? -1 : 0) : idx;
      pauseMenuItems[(from + step + n) % n].focus();
      break;
    }
    case "ArrowLeft":
    case "ArrowRight":
      e.preventDefault();
      if (document.activeElement === pauseLevelSelect)
        setStartLevel(startLevel + (e.code === "ArrowRight" ? 1 : -1));
      break;
    case "Enter":
    case "NumpadEnter":
      e.preventDefault();
      if (e.repeat) break;
      if (idx !== -1 && document.activeElement !== pauseLevelSelect)
        document.activeElement.click();
      break;
    case "Tab": {
      // El foco no sale del menú (aria-modal).
      e.preventDefault();
      const n = pauseMenuItems.length;
      const step = e.shiftKey ? -1 : 1;
      const from = idx === -1 ? (step === 1 ? -1 : 0) : idx;
      pauseMenuItems[(from + step + n) % n].focus();
      break;
    }
    case "Space":
      e.preventDefault(); // no activa botones ni hace scroll
      break;
  }
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      // endGame() ya canceló el frame; no reprogramar el bucle.
      if (gameOver) {
        draw();
        return;
      }
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" ? "light" : "dark";
  } catch (e) {
    return "dark";
  }
}

function applyTheme(name, persist) {
  theme = name === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  const isLight = theme === "light";
  themeBtn.setAttribute("aria-checked", String(isLight));
  themeBtn.setAttribute("aria-label", "Tema claro");
  themeLabel.textContent = isLight ? "CLARO" : "OSCURO";
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (e) {
      /* sin almacenamiento */
    }
  }
  // Con el bucle detenido (pausa/game over) el canvas no se redibuja solo.
  if (current && next) {
    draw();
    drawNext();
  }
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add("hidden");
  pauseMenu.classList.add("hidden");
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener("keydown", (e) => {
  if (
    (e.code === "KeyP" || e.code === "Escape") &&
    !(e.ctrlKey || e.metaKey || e.altKey)
  ) {
    e.preventDefault();
    if (!e.repeat) togglePause();
    return;
  }
  if (paused) {
    handlePauseMenuKey(e);
    return;
  }
  if (gameOver) return;
  if (performance.now() < inputGuardUntil) {
    if (e.code === "Space") e.preventDefault();
    return;
  }
  if (skipRepeats) {
    if (e.repeat) {
      if (e.code === "Space") e.preventDefault();
      return;
    }
    skipRepeats = false;
  }
  switch (e.code) {
    case "ArrowLeft":
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case "ArrowRight":
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case "ArrowDown":
      softDrop();
      break;
    case "ArrowUp":
    case "KeyX":
      tryRotate();
      break;
    case "Space":
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener("click", init);

pauseResumeBtn.addEventListener("click", () => {
  if (paused) closePauseMenu();
});
pauseRestartBtn.addEventListener("click", restartFromMenu);
pauseControlsBtn.addEventListener("click", toggleControlsList);
for (let n = MIN_START_LEVEL; n <= MAX_START_LEVEL; n++) {
  const opt = document.createElement("option");
  opt.value = String(n);
  opt.textContent = String(n);
  pauseLevelSelect.appendChild(opt);
}
pauseLevelSelect.addEventListener("change", () => {
  setStartLevel(parseInt(pauseLevelSelect.value, 10));
});
startLevel = loadStartLevel();
pauseLevelSelect.value = String(startLevel);

themeBtn.addEventListener("click", () => {
  applyTheme(theme === "light" ? "dark" : "light", true);
  themeBtn.blur(); // evita que Espacio (caída) active el interruptor
});

applyTheme(loadTheme(), false);
init();
