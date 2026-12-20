# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Resumen

Tetris en JavaScript vanilla + HTML5 Canvas. Sin dependencias, sin `package.json`, sin build, sin linter y sin tests. Toda la documentación, la interfaz y los textos visibles están en castellano: mantener ese idioma.

## Ejecutar

```bash
python3 -m http.server 8000   # luego abrir http://localhost:8000
# o simplemente: open index.html
```

No hay suite de tests: los cambios se verifican jugando en el navegador.

## Arquitectura

- `index.html` declara el DOM (canvas `#board` de 300×600, canvas `#next-canvas` de 120×120, HUD y un único `#overlay`) y carga `game.js` como script clásico (no es un módulo ES).
- `game.js` contiene toda la lógica con **estado global mutable** (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`…) declarado con `let` a nivel superior. `init()` reinicia todo ese estado y también se usa como handler del botón «Reiniciar».
- `style.css` solo aporta estética; la clase `.hidden` muestra/oculta el overlay.

Detalles que requieren leer varias partes para entenderse:

- **Índice de pieza = color = valor de celda.** Las matrices de `PIECES[type]` guardan el propio índice `type` (1–7) en sus celdas, y ese mismo índice se usa en `COLORS`. Por eso `merge()` copia los valores de la forma directamente al `board`. Si se añade una pieza, hay que extender `PIECES`, `COLORS` y el `* 7` de `randomPiece()` a la vez.
- **Dimensiones acopladas.** `COLS × BLOCK` y `ROWS × BLOCK` deben coincidir con `width`/`height` de `#board` en `index.html`; `drawNext()` asume una rejilla de 4×4 bloques de 30 px (= 120 px del `#next-canvas`).
- **Colisiones** (`collide`) permiten `y < 0` (filas por encima del tablero), pero no fuera de los laterales ni del fondo. Rotación = `rotateCW` + wall kicks en `tryRotate` (desplazamientos 0, −1, +1, −2, +2).
- **Flujo de fijado:** caída por gravedad, soft drop y hard drop terminan todos en `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. El game over se detecta en `spawn()` cuando la pieza nueva ya colisiona.
- **Nivel y velocidad** se recalculan únicamente dentro de `clearLines()` (`level = floor(lines/10)+1`, `dropInterval = max(100, 1000 − (level−1)·90)`).
- **Bucle:** `loop()` con `requestAnimationFrame` acumula `dt` en `dropAccum`. La pausa y el game over detienen el bucle con `cancelAnimationFrame(animId)`; reanudar vuelve a llamar a `loop()` reseteando `lastTime`.
- **Overlay compartido:** `#overlay` sirve tanto para PAUSA como para GAME OVER; el texto se cambia en `togglePause()` / `endGame()`.
- **HUD:** `updateHUD()` se llama tras cada `keydown` y en `clearLines()`; la caída por gravedad no lo actualiza.
- **Tema claro/oscuro.** Los colores de CSS son variables (`:root` = oscuro por defecto, `[data-theme="light"]` = claro). Los canvas leen sus colores de la skin activa (`SKINS`, por tema); `THEMES` conserva la paleta, rejilla y resalte de la skin Retro. Si se añade una pieza hay que extender también `COLORS_LIGHT` y las paletas `colors.dark`/`colors.light` de cada skin. `applyTheme()` fija `data-theme`, guarda la preferencia en `localStorage` (clave `tetris-theme`, con `try/catch`) y redibuja los canvas porque en pausa/game over el bucle está detenido. `init()` no toca el tema.
- **Skins visuales.** `SKINS` (`retro`, `neon`, `pastel`, `pixel`) define por tema la paleta (`colors.dark`/`colors.light`, arrays de 8 con `null` en el índice 0, mismo orden que `PIECES`), la rejilla (`grid`), el fondo del canvas (`background`) y una función de dibujo propia. `drawBlock()` mantiene su firma, aplica `alpha` (fantasma = 0.2) y delega en `SKINS[skin].drawBlock(context, px, py, color, size)` con coordenadas en píxeles. `draw()`/`drawNext()` pintan el fondo de la skin en el canvas (el `background` CSS queda tapado) y `drawGrid()` usa su rejilla. Neon usa `shadowBlur` y lo resetea a 0 tras cada bloque; Pastel usa `roundRect` con fallback por arcos; Pixel art dibuja un bisel/motas deterministas. `applySkin()` valida el nombre (fallback `retro`), fija `data-skin` en `<html>` (retoques CSS, p. ej. glow del borde en neon), guarda en `localStorage` (clave `tetris-skin`, con `try/catch`) y redibuja; el `<select id="skin-select">` hace `blur()` tras cambiar para que flechas/Espacio no lo manipulen. `init()` no toca la skin.
