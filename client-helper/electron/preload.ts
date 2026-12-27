import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActivityLogEntry,
  ArenaDraftOffer,
  CapsuleSummary,
  ChampionShardSummary,
  ClientStatus,
  DisenchantResult,
  FriendsListSnapshot,
  HelperConfig,
  LobbyMode,
  OpenCapsulesResult,
} from './types';
import type { UpdateInfo } from './updater';

export interface ArenaHelperApi {
  getConfig: () => Promise<HelperConfig>;
  updateConfig: (patch: Partial<HelperConfig>) => Promise<HelperConfig>;
  getStatus: () => Promise<ClientStatus>;
  getLogs: () => Promise<ActivityLogEntry[]>;
  clearLogs: () => Promise<void>;
  setChampionNames: (
    entries: Array<{ id: number; name: string; key?: string }>
  ) => Promise<void>;
  getShardSummary: () => Promise<ChampionShardSummary | null>;
  disenchantShards: (
    mode: 'duplicates' | 'all' | 'owned-cosmetics' | 'eternals'
  ) => Promise<DisenchantResult>;
  getCapsuleSummary: () => Promise<CapsuleSummary | null>;
  openAllCapsules: () => Promise<OpenCapsulesResult>;
  restartUx: () => Promise<{ ok: boolean; error?: string }>;
  createLobby: (mode: LobbyMode) => Promise<{ ok: boolean; error?: string }>;
  inviteSquad: () => Promise<{
    ok: boolean;
    invitedCount: number;
    error?: string;
  }>;
  leaveLobby: () => Promise<{ ok: boolean; error?: string }>;
  getFriends: () => Promise<FriendsListSnapshot>;
  removeFriend: (
    chatId: string,
    label?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  checkForUpdates: () => Promise<UpdateInfo>;
  getUpdateInfo: () => Promise<UpdateInfo | null>;
  installUpdate: () => Promise<{
    ok: boolean;
    mode: 'self-update' | 'browser';
    error?: string;
  }>;
  openReleasePage: () => Promise<void>;
  getDraftOffer: () => Promise<ArenaDraftOffer | null>;
  selectDraftChampion: (
    actionId: number,
    championId: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onStatusChange: (cb: (status: ClientStatus) => void) => () => void;
  onLog: (cb: (entry: ActivityLogEntry) => void) => () => void;
  onUpdateAvailable: (cb: (info: UpdateInfo) => void) => () => void;
  onUpdateStatus: (
    cb: (status: {
      state: 'checking' | 'done';
      manual: boolean;
      info?: UpdateInfo;
    }) => void
  ) => () => void;
  onDraftOffer: (cb: (offer: ArenaDraftOffer | null) => void) => () => void;
  windowMinimize: () => void;
  windowClose: () => void;
}

const api: ArenaHelperApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  getStatus: () => ipcRenderer.invoke('status:get'),
  getLogs: () => ipcRenderer.invoke('logs:get'),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),
  setChampionNames: (entries) => ipcRenderer.invoke('champions:setNames', entries),
  getShardSummary: () => ipcRenderer.invoke('loot:getShardSummary'),
  disenchantShards: (mode) => ipcRenderer.invoke('loot:disenchant', mode),
  getCapsuleSummary: () => ipcRenderer.invoke('loot:getCapsuleSummary'),
  openAllCapsules: () => ipcRenderer.invoke('loot:openCapsules'),
  restartUx: () => ipcRenderer.invoke('client:restartUx'),
  createLobby: (mode) => ipcRenderer.invoke('lobby:create', mode),
  inviteSquad: () => ipcRenderer.invoke('lobby:inviteSquad'),
  leaveLobby: () => ipcRenderer.invoke('lobby:leave'),
  getFriends: () => ipcRenderer.invoke('friends:list'),
  removeFriend: (chatId, label) =>
    ipcRenderer.invoke('friends:remove', chatId, label),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  getUpdateInfo: () => ipcRenderer.invoke('update:getInfo'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleasePage: () => ipcRenderer.invoke('update:openRelease'),
  getDraftOffer: () => ipcRenderer.invoke('draft:getOffer'),
  selectDraftChampion: (actionId, championId) =>
    ipcRenderer.invoke('draft:select', actionId, championId),
  onStatusChange: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, status: ClientStatus) =>
      cb(status);
    ipcRenderer.on('status:changed', listener);
    return () => ipcRenderer.removeListener('status:changed', listener);
  },
  onLog: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      entry: ActivityLogEntry
    ) => cb(entry);
    ipcRenderer.on('logs:entry', listener);
    return () => ipcRenderer.removeListener('logs:entry', listener);
  },
  onUpdateAvailable: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      info: UpdateInfo
    ) => cb(info);
    ipcRenderer.on('update:available', listener);
    return () => ipcRenderer.removeListener('update:available', listener);
  },
  onUpdateStatus: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      status: { state: 'checking' | 'done'; manual: boolean; info?: UpdateInfo }
    ) => cb(status);
    ipcRenderer.on('update:status', listener);
    return () => ipcRenderer.removeListener('update:status', listener);
  },
  onDraftOffer: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      offer: ArenaDraftOffer | null
    ) => cb(offer);
    ipcRenderer.on('draft:offer', listener);
    return () => ipcRenderer.removeListener('draft:offer', listener);
  },
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowClose: () => ipcRenderer.send('window:close'),
};

contextBridge.exposeInMainWorld('arenaHelper', api);
