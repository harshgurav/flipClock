# Minimalist Flip Clock & Focus Timer CRUD App

An ultra-minimalist fullscreen black split-flap clock, Pomodoro, and long-session focus application built with **React (Vite)**, **Node.js / Express**, and **SQLite (`node:sqlite`)**.

## Live Demo

**[Launch Flip Clock on GitHub Pages](https://harshgurav.github.io/flipClock/)**

> *Note: The GitHub Pages deployment hosts the static React frontend; backend Express/SQLite persistence features require running the server locally.*

## Design & Interaction

- **Pure Clock Canvas**: Only the 3D split-flap clock sits on the screen — zero page clutter or unnecessary text.
- **Idle Auto-Hide**: When your cursor stops moving, all buttons and menus fade out completely (`cursor: none`) so only the clock remains visible.
- **Subtle Outline Controls → Fill on Hover**: Moving the cursor reveals subtle outline buttons at the top (`Clock / Pomodoro / Timer`, `Zones`, `Audio`, `Night`) that fill solidly with color on hover.
- **Red Night Mode**: One-click `Night` mode switches digits, cards, and UI accents to low-glare crimson red on pitch black.
- **Dropdown-Driven Actions**:
  - **Timer Dropdown**: Switch between `Clock` (12H/24H & Seconds), `Pomodoro` (Focus/Short/Long + Presets CRUD), and `Long` sessions (`1h`–`6h` or custom `h:m` + Presets CRUD). Selecting **Long** automatically reveals **Timed Todos** inside the dropdown with auto-advancing sequential or manual task countdowns.
  - **Zones Dropdown**: Switch between Local time and saved World Timezones (`GET/POST/PUT/DELETE /api/timezones`).
  - **Audio Dropdown**: Simple one-click focus audio selector (`Off`, `Rain`, `White Noise`, `Brown Noise`, `Thunderstorm`, `Forest Wind`, `Fireplace`) with a single volume slider.

## Run Locally

```powershell
npm run dev
```

- **Frontend**: `http://localhost:5173`
- **REST API**: `http://localhost:3001/api`
