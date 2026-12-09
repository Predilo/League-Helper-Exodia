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

To build or auto-update the standalone `binary/Client Tools.exe`:

```powershell
npm run build:exe
npm run watch:exe
```
*(A git `post-commit` hook also rebuilds `client-helper/binary/Client Tools.exe` automatically whenever changes under `client-helper/` are committed.)*

## Publishing Updates for Friends (GitHub Releases)

1. Bump `"version"` in `client-helper/package.json` (e.g. `1.0.0` → `1.1.0`).
2. Run `npm run build:exe` to produce `client-helper/binary/Client Tools.exe`.
3. Create a GitHub Release on `Predilo/League-Helper-Exodia` with tag `v1.1.0` and attach `Client Tools.exe`.
4. Friends running `Client Tools.exe` will see the **Update Now** banner on launch and can self-update in one click.
