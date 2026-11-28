# Bounce

A quiet, typographic ball-rolling game in eight levels. Collect every ring, find the way out.
Built with plain HTML, CSS and JavaScript. No build step, no dependencies.

[Play Now](https://iamyvj.github.io/bounce)

Inspired by the bouncing-ball platformers of early mobile phones. All art, levels and code are original.

## How to play

- Roll and bounce through each level. Collect **every ring** to open the exit, then reach it.
- You have **3 lives** (max 5). Spikes and patrollers cost a life; falling out of the world does too.
- **Checkpoints** (small flags) save your respawn point. Rings you already collected stay collected.
- Pale blocks with an accent bar are **bounce blocks**. Roll or land on one to be launched upward.
- Thin bars are **one-way platforms**: jump up through them, land on top.

Score: 100 per ring, +1000 per level, a time bonus against par, and +500 for a flawless level.

## Controls

| Action | Keyboard | Touch |
| ------ | -------- | ----- |
| Move | Arrow keys / A D | On-screen left / right |
| Jump | Up / W / Space (hold to keep bouncing) | On-screen jump |
| Pause | P or Esc | Pause link |
| Mute | M | Sound link |

## Features

- 8 hand-built levels with a gentle difficulty ramp; clearing a level unlocks the next.
- Best score, unlocked levels, theme and sound preference saved in `localStorage`.
- Light and dark themes (follows your system, with a manual toggle).
- Responsive canvas, crisp on high-DPI screens; touch controls with safe-area support.
- Respects `prefers-reduced-motion`. Optional tiny synthesized sound effects.
- Auto-pauses when the tab loses focus.

## Run locally

Open `index.html`, or serve the folder:

```
python -m http.server
```

## Level format

Levels live in [`levels.js`](levels.js) as rows of text:

| Char | Meaning | Char | Meaning |
| ---- | ------- | ---- | ------- |
| `.` | empty | `o` | ring |
| `#` | solid | `+` | extra life |
| `=` | one-way platform | `*` | checkpoint |
| `B` | bounce block | `x` / `y` | patroller (horizontal / vertical) |
| `^` / `v` | floor / ceiling spike | `S` / `E` | start / exit |

Dev flags: `?level=N` jumps straight to a level, `?debug` shows hitboxes and FPS.

## Deploy

Static site. Push to `main`, then Settings > Pages > Deploy from a branch > `main` / root.

## Tech

Plain HTML/CSS/JS on a `<canvas>`. Fonts: Fraunces and IBM Plex Mono via Google Fonts.
[GoatCounter](https://www.goatcounter.com) provides a privacy-friendly pageview count; the game plays the same if it is blocked.

## License

[MIT](LICENSE)
