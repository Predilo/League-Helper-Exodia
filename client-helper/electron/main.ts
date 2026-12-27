import path from 'node:path';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  Tray,
} from 'electron';
import { ConfigStore, FriendsCacheStore } from './store';
import { ArenaAutomationEngine } from './automation';
import { syncExodiaHandbook } from './exodia';
import {
  checkForGitHubUpdate,
  installGitHubUpdate,
  UpdateInfo,
} from './updater';
import type { HelperConfig, LobbyMode } from './types';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let store: ConfigStore;
let friendsCache: FriendsCacheStore;
let engine: ArenaAutomationEngine;
let latestUpdateInfo: UpdateInfo | null = null;
let checkingUpdates = false;

const isDev =
  !app.isPackaged &&
  Boolean(process.env.VITE_DEV_SERVER_URL || process.env.NODE_ENV === 'development');

let lastRevealedDraftActionId: number | null = null;

function showMainWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function forceRevealWindow() {
  showMainWindow();
  if (!mainWindow) return;
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.focus();
  setTimeout(() => {
    mainWindow?.setAlwaysOnTop(false);
  }, 350);
}

function quitApp() {
  isQuitting = true;
  engine?.stop();
  tray?.destroy();
  tray = null;
  app.quit();
}

function updateTrayMenu() {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Client Tools',
      click: () => showMainWindow(),
    },
    {
      label: checkingUpdates ? 'Checking for Updates...' : 'Check for Updates',
      enabled: !checkingUpdates,
      click: () => {
        showMainWindow();
        void runUpdateCheck(true);
      },
    },
    { type: 'separator' },
    {
      label: 'Exit Client Tools',
      click: () => quitApp(),
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function sendAppLog(
  level: 'info' | 'success' | 'warn' | 'error',
  message: string
) {
  const now = new Date();
  const timestamp = now.toTimeString().slice(0, 8);
  mainWindow?.webContents.send('logs:entry', {
    id: `app-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    level,
    message,
  });
}

async function runUpdateCheck(manual = false): Promise<UpdateInfo> {
  if (checkingUpdates && latestUpdateInfo) {
    return latestUpdateInfo;
  }
  checkingUpdates = true;
  updateTrayMenu();
  if (manual) {
    mainWindow?.webContents.send('update:status', {
      state: 'checking',
      manual: true,
    });
    sendAppLog('info', 'Checking for updates...');
  }

  let info: UpdateInfo;
  try {
    info = await checkForGitHubUpdate();
  } finally {
    checkingUpdates = false;
    updateTrayMenu();
  }

  latestUpdateInfo = info;
  if (info.updateAvailable) {
    mainWindow?.webContents.send('update:available', info);
    sendAppLog(
      'success',
      `Update available: Client Tools v${info.latestVersion} (current v${info.currentVersion})`
    );
  } else if (manual) {
    if (info.error) {
      sendAppLog('warn', `Update check failed: ${info.error}`);
    } else {
      sendAppLog(
        'info',
        `You're up to date (v${info.currentVersion}).`
      );
    }
  }

  mainWindow?.webContents.send('update:status', {
    state: 'done',
    manual,
    info,
  });
  return info;
}

function createTray() {
  const iconPath = path.join(__dirname, '../assets/icon.png');
  const trayIcon = nativeImage
    .createFromPath(iconPath)
    .resize({ width: 16, height: 16 });

  tray = new Tray(trayIcon);
  tray.setToolTip('Client Tools');
  updateTrayMenu();
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 846,
    minWidth: 740,
    minHeight: 680,
    frame: false,
    backgroundColor: '#121315',
    title: 'Client Tools',
    icon: path.join(__dirname, '../assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Closing via X hides to system tray instead of exiting
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Single-instance lock so double-clicking Client Tools.exe restores the tray window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    store = new ConfigStore(userDataDir);
    friendsCache = new FriendsCacheStore(userDataDir);
    engine = new ArenaAutomationEngine(
      store.get(),
      {
        onStatusChange: (status) => {
          mainWindow?.webContents.send('status:changed', status);
        },
        onLog: (entry) => {
          mainWindow?.webContents.send('logs:entry', entry);
        },
        onDraftOffer: (offer) => {
          mainWindow?.webContents.send('draft:offer', offer);
          if (offer && offer.actionId !== lastRevealedDraftActionId) {
            lastRevealedDraftActionId = offer.actionId;
            forceRevealWindow();
          } else if (!offer) {
            lastRevealedDraftActionId = null;
          }
        },
      },
      friendsCache
    );

    ipcMain.handle('config:get', () => store.get());
    ipcMain.handle('config:update', (_event, patch: Partial<HelperConfig>) => {
      const updated = store.update(patch);
      engine.updateConfig(updated);
      return updated;
    });
    ipcMain.handle('status:get', () => engine.getStatus());
    ipcMain.handle('logs:get', () => engine.getLogs());
    ipcMain.handle('logs:clear', () => {
      engine.clearLogs();
    });
    ipcMain.handle(
      'champions:setNames',
      (_event, entries: Array<{ id: number; name: string; key?: string }>) => {
        engine.setChampionNames(entries);
      }
    );
    ipcMain.handle('loot:getShardSummary', () =>
      engine.getChampionShardSummary()
    );
    ipcMain.handle(
      'loot:disenchant',
      (
        _event,
        mode: 'duplicates' | 'all' | 'owned-cosmetics' | 'eternals'
      ) => engine.disenchantLoot(mode)
    );
    ipcMain.handle('loot:getCapsuleSummary', () => engine.getCapsuleSummary());
    ipcMain.handle('loot:openCapsules', () => engine.openAllCapsules());
    ipcMain.handle('client:restartUx', () => engine.restartClientUx());
    ipcMain.handle(
      'lobby:create',
      (_event, mode: LobbyMode) => engine.createLobby(mode)
    );
    ipcMain.handle('lobby:inviteSquad', () => engine.inviteSquad());
    ipcMain.handle('lobby:leave', () => engine.leaveLobby());
    ipcMain.handle('friends:list', () => engine.getFriends());
    ipcMain.handle(
      'friends:remove',
      (_event, chatId: string, label?: string) =>
        engine.removeFriend(chatId, label)
    );
    ipcMain.handle('update:check', () => runUpdateCheck(true));
    ipcMain.handle('update:getInfo', () => latestUpdateInfo);
    ipcMain.handle('update:install', async () => {
      const info = latestUpdateInfo ?? (await runUpdateCheck());
      if (!info.updateAvailable) {
        return { ok: false, mode: 'browser' as const, error: 'Already up to date.' };
      }
      return installGitHubUpdate(info, () => quitApp());
    });
    ipcMain.handle('update:openRelease', async () => {
      if (latestUpdateInfo?.releaseUrl) {
        await shell.openExternal(latestUpdateInfo.releaseUrl);
      }
    });
    ipcMain.handle('draft:getOffer', () => engine.getActiveDraftOffer());
    ipcMain.handle(
      'draft:select',
      async (_event, actionId: number, championId: number) => {
        const res = await engine.selectDraftChampion(actionId, championId);
        if (res.ok) {
          mainWindow?.hide();
        }
        return res;
      }
    );

    ipcMain.on('window:minimize', () => mainWindow?.minimize());
    ipcMain.on('window:close', () => mainWindow?.hide());

    createTray();
    createWindow();
    engine.start();

    // Sync latest Exodia handbook from GitHub in the background for standalone .exe users
    void syncExodiaHandbook(app.getPath('userData'));

    // Check GitHub Releases 4s after launch
    setTimeout(() => {
      void runUpdateCheck();
    }, 4000);

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    if (isQuitting && process.platform !== 'darwin') {
      app.quit();
    }
  });
}
