import path from 'node:path';
import { app, BrowserWindow, ipcMain } from 'electron';
import { ConfigStore } from './store';
import { ArenaAutomationEngine } from './automation';
import type { HelperConfig } from './types';

let mainWindow: BrowserWindow | null = null;
let store: ConfigStore;
let engine: ArenaAutomationEngine;

const isDev = !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL || process.env.NODE_ENV === 'development');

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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  store = new ConfigStore(app.getPath('userData'));
  engine = new ArenaAutomationEngine(store.get(), {
    onStatusChange: (status) => {
      mainWindow?.webContents.send('status:changed', status);
    },
    onLog: (entry) => {
      mainWindow?.webContents.send('logs:entry', entry);
    },
  });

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
    (_event, mode: 'arena' | 'aram' | 'practice') => engine.createLobby(mode)
  );
  ipcMain.handle('lobby:inviteSquad', () => engine.inviteSquad());
  ipcMain.handle('lobby:leave', () => engine.leaveLobby());
  ipcMain.handle('friends:list', () => engine.getFriends());
  ipcMain.handle(
    'friends:remove',
    (_event, chatId: string, label?: string) =>
      engine.removeFriend(chatId, label)
  );
  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:close', () => mainWindow?.close());

  createWindow();
  engine.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  engine?.stop();
  if (process.platform !== 'darwin') app.quit();
});
