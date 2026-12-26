# Discovery One: 2001 Mission Control

Interactive full-stack spacecraft telemetry console and **HAL 9000** heuristic terminal inspired by *2001: A Space Odyssey*.

## Features

- **HAL 9000 Heuristic Console**: Interactive optical lens indicator, natural-language & quick-preset shipboard directive processor (`open pod bay doors`, `simulate ae-35 fault`, `bench test ae-35`, `emergency airlock override`, `scan monolith`, `play chess`, `disconnect memory`), interactive 16-bank Logic Memory Center carrier matrix, and toggleable Web Audio API cockpit acoustics.
- **Heliocentric Jupiter Trajectory & TMA-2 Spectrometer**: Dual HTML5 Canvas plot of *Discovery One*'s Earth-to-Jupiter transfer arc with timeline scrubbing (`Day 1`–`Day 260`) and a live `1 : 4 : 9` prime-square harmonic waveform analyzer at `2265.42 MHz`.
- **Ship Subsystem Telemetry**: Real-time controls for the AE-35 S-Band high-gain antenna unit, forward EVA Pod Bay deck (`Betty`, `Nina`, `Maria`), centrifuge artificial-gravity carousel (`RPM` / `G`), magnetic-confinement plasma reactor (`MW`), and survey crew cryogenic hibernation loop.
- **Express + Serverless API**: Serves `/api/mission`, `/api/mission/reset`, and `/api/command` via Express on `0.0.0.0:$PORT` as well as top-level `/api/*` serverless handlers for zero-config cloud hosting.

## Local Development

```bash
npm install
npm run dev
```

The unified Express + Vite server listens on `http://0.0.0.0:3000` (or `$PORT`).

## Scripts

- `npm run dev` — Start Express + Vite HMR server on `0.0.0.0:${PORT:-3000}`
- `npm run build` — Type-check and build production static bundle into `dist/`
- `npm start` — Run production Express server serving `dist/` and `/api/*`
- `npm run lint` — Run TypeScript strict check (`tsc --noEmit`)
- `npm test` — Run Vitest unit, API, and React component test suite
