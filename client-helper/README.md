# Client Tools

A lightweight desktop companion for League of Legends **Arena** built with Electron, React, TypeScript, and Tailwind CSS using the local LCU API.

## Features
- **Auto-Accept Match:** Automatically accepts Ready Checks as soon as queue pops.
- **Auto-Ban Priority List:** Reorderable (drag & drop or arrows) priority list with support for **No Ban** (`-1`).
- **Auto-Pick Priority List:** Reorderable priority list with support for Arena **Bravery** (`-3`).
- **Arena-Only Guard:** Limits auto-ban and auto-pick to Arena and Multi-Team Arena (`queueId 1700/1710`, `mapId 30`, `CHERRY`/`ARENA`) so it never interferes with Ranked or ARAM.
- **Live Data Dragon Catalog:** Automatically fetches the latest champion list and portraits.
- **Persistent Settings:** Automatically saves your toggles and priority lists locally.

## Run

```powershell
cd client-helper
npm install
npm start
```

For hot-reloading development:

```powershell
npm run dev
```
