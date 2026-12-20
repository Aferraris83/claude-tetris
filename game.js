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

// ---- Skins visuales ----
// Cada skin define paleta, rejilla y fondo del canvas por tema, y su propia
// función de dibujo de bloque. Las paletas siguen el orden de índices de PIECES.
const SKIN_KEY = "tetris-skin";
const SKINS = {
  retro: {
    label: "Retro",
    colors: { dark: COLORS, light: COLORS_LIGHT },
    grid: { dark: THEMES.dark.grid, light: THEMES.light.grid },
    background: { dark: "#1a1a25", light: "#ffffff" },
    drawBlock: drawBlockRetro,
  },
  neon: {
    label: "Neon",
    colors: {
      dark: [null, "#00f0ff", "#fff200", "#d200ff", "#39ff14", "#ff2052", "#3d7bff", "#ff8c00"],
      light: [null, "#00f0ff", "#fff200", "#d200ff", "#39ff14", "#ff2052", "#3d7bff", "#ff8c00"],
    },
    grid: { dark: "#121224", light: "#121224" },
    background: { dark: "#000000", light: "#000000" },
    drawBlock: drawBlockNeon,
  },
  pastel: {
    label: "Pastel",
    colors: {
      dark: [null, "#a8e6ef", "#fdf1a8", "#d9b8f0", "#b8e6c1", "#f7b7c3", "#b9cff7", "#fbd3a8"],
      light: [null, "#8fd8e3", "#f6e27f", "#cba3eb", "#9fd8ab", "#f29fb0", "#9fbdf2", "#f7bf86"],
    },
    grid: { dark: "#2b2a3a", light: "#f1e9e2" },
    background: { dark: "#232232", light: "#fffaf5" },
    drawBlock: drawBlockPastel,
  },
  pixel: {
    label: "Pixel art",
    colors: {
      dark: [null, "#3cbcfc", "#f8b800", "#b853d8", "#58d854", "#e83c3c", "#3c64fc", "#f87858"],
      light: [null, "#0088d8", "#e09800", "#9028c0", "#30b030", "#d02020", "#2044d8", "#e05828"],
    },
    grid: { dark: "#1c1c2c", light: "#d8d8cc" },
    background: { dark: "#10101a", light: "#ecece0" },
    drawBlock: drawBlockPixel,
  },
};
let skin = "retro";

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
const skinSelect = document.getElementById("skin-select");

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
    level = Math.floor(lines / 10) + 1;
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

// Delega en la skin activa; `alpha` (p. ej. 0.2 en la pieza fantasma) se
// aplica aquí para todas las skins.
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const s = SKINS[skin];
  const color = s.colors[theme][colorIndex];
  context.globalAlpha = alpha ?? 1;
  s.drawBlock(context, x * size, y * size, color, size);
  context.globalAlpha = 1;
}

// Retro: aspecto clásico (bloque plano + franja de resalte).
function drawBlockRetro(context, px, py, color, size) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  context.fillStyle = THEMES[theme].highlight;
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

// Neon: interior translúcido y contorno con brillo (shadowBlur).
function drawBlockNeon(context, px, py, color, size) {
  const base = context.globalAlpha;
  context.globalAlpha = base * 0.35;
  context.fillStyle = color;
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.globalAlpha = base;
  context.shadowColor = color;
  context.shadowBlur = size / 2;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  // Resetear para no contaminar la rejilla ni otros dibujos.
  context.shadowBlur = 0;
  context.shadowColor = "transparent";
}

// Traza un rectángulo redondeado; usa roundRect si existe.
function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (typeof context.roundRect === "function") {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  context.lineTo(x + w, y + h - r);
  context.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  context.lineTo(x + r, y + h);
  context.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  context.lineTo(x, y + r);
  context.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  context.closePath();
}

// Pastel: colores suaves con esquinas redondeadas y brillo suave.
function drawBlockPastel(context, px, py, color, size) {
  const r = size / 5;
  roundedRectPath(context, px + 2, py + 2, size - 4, size - 4, r);
  context.fillStyle = color;
  context.fill();
  roundedRectPath(context, px + 5, py + 4, size - 10, size / 4, r / 2);
  context.fillStyle = "rgba(255,255,255,0.4)";
  context.fill();
}

// Pixel art: bisel de píxeles claro/oscuro y motas fijas (determinista).
function drawBlockPixel(context, px, py, color, size) {
  const p = Math.max(3, Math.min(5, Math.floor(size / 6)));
  const n = Math.floor(size / p);
  const off = Math.floor((size - n * p) / 2);
  const ox = px + off;
  const oy = py + off;
  context.fillStyle = color;
  context.fillRect(ox, oy, n * p, n * p);
  // Bisel: arriba/izquierda claro, abajo/derecha oscuro.
  context.fillStyle = "rgba(255,255,255,0.45)";
  context.fillRect(ox, oy, n * p - p, p);
  context.fillRect(ox, oy + p, p, n * p - 2 * p);
  context.fillStyle = "rgba(0,0,0,0.35)";
  context.fillRect(ox + p, oy + n * p - p, n * p - p, p);
  context.fillRect(ox + n * p - p, oy, p, n * p - p);
  // Motas internas fijas.
  context.fillStyle = "rgba(255,255,255,0.6)";
  context.fillRect(ox + p, oy + p, p, p);
  context.fillStyle = "rgba(0,0,0,0.18)";
  for (let i = 2; i < n - 1; i++)
    for (let j = 2; j < n - 1; j++)
      if ((i + j * 2) % 4 === 0) context.fillRect(ox + i * p, oy + j * p, p, p);
}

// Pinta el fondo de la skin activa en un canvas.
function drawSkinBackground(context, c) {
  context.fillStyle = SKINS[skin].background[theme];
  context.fillRect(0, 0, c.width, c.height);
}

function drawGrid() {
  ctx.strokeStyle = SKINS[skin].grid[theme];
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
  drawSkinBackground(ctx, canvas);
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
  drawSkinBackground(nextCtx, nextCanvas);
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
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = "PAUSA";
    overlayScore.textContent = "";
    overlay.classList.remove("hidden");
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

function loadSkin() {
  try {
    return localStorage.getItem(SKIN_KEY);
  } catch (e) {
    return null;
  }
}

function applySkin(name, persist) {
  skin = Object.prototype.hasOwnProperty.call(SKINS, name) ? name : "retro";
  document.documentElement.dataset.skin = skin;
  skinSelect.value = skin;
  if (persist) {
    try {
      localStorage.setItem(SKIN_KEY, skin);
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
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add("hidden");
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener("keydown", (e) => {
  if (e.code === "KeyP") {
    togglePause();
    return;
  }
  if (paused || gameOver) return;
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

themeBtn.addEventListener("click", () => {
  applyTheme(theme === "light" ? "dark" : "light", true);
  themeBtn.blur(); // evita que Espacio (caída) active el interruptor
});

skinSelect.addEventListener("change", () => {
  applySkin(skinSelect.value, true);
  skinSelect.blur(); // evita que flechas/Espacio cambien la skin en vez de jugar
});

applyTheme(loadTheme(), false);
applySkin(loadSkin(), false);
init();
