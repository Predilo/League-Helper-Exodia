export interface ChampionEntry {
  id: number;
  name: string;
  key: string;
  imageUrl?: string;
  special?: 'no-ban' | 'bravery';
}

export type LobbyMode = 'arena' | 'aram-mayhem' | 'aram' | 'ranked';

export type PriorityMode = 'arena' | 'aram-mayhem' | 'aram' | 'ranked';

export type RankedRole = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY';

export type RankedPositionPreference = RankedRole | 'FILL';

export interface RolePriorityLists {
  banPriority: number[];
  pickPriority: number[];
}

export type RankedRolePriorities = Record<RankedRole, RolePriorityLists>;

export interface PriorityPreset {
  id: string;
  name: string;
  mode: PriorityMode;
  role?: RankedRole;
  banPriority: number[];
  pickPriority: number[];
  createdAt: string;
}

export const RANKED_ROLES: RankedRole[] = [
  'TOP',
  'JUNGLE',
  'MIDDLE',
  'BOTTOM',
  'UTILITY',
];

export function createEmptyRankedRolePriorities(): RankedRolePriorities {
  return {
    TOP: { banPriority: [], pickPriority: [] },
    JUNGLE: { banPriority: [], pickPriority: [] },
    MIDDLE: { banPriority: [], pickPriority: [] },
    BOTTOM: { banPriority: [], pickPriority: [] },
    UTILITY: { banPriority: [], pickPriority: [] },
  };
}

export interface HelperConfig {
  autoAccept: boolean;
  autoBanEnabled: boolean;
  autoPickEnabled: boolean;
  draftPickEnabled: boolean;
  randomizePick: boolean;
  openExodiaOnPick: boolean;
  autoPlayAgain: boolean;
  soundEnabled: boolean;
  arenaOnly: boolean;
  actionDelayMs: number;
  banPriority: number[];
  pickPriority: number[];
  aramMayhemPickPriority: number[];
  aramPickPriority: number[];
  rankedPrimaryRole: RankedPositionPreference;
  rankedSecondaryRole: RankedPositionPreference;
  rankedRolePriorities: RankedRolePriorities;
  priorityPresets: PriorityPreset[];
  squadMembers: string[];
  starredFriends: string[];
  autoAcceptInvitesEnabled: boolean;
  autoAcceptInviteFriends: string[];
  autoInviteEnabled: boolean;
  autoInviteFriends: string[];
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export interface ClientStatus {
  connected: boolean;
  summonerName: string | null;
  phase: string;
  isArena: boolean;
  activeMode: PriorityMode | null;
  queueId: number | null;
  mapId: number | null;
  lastAction: string | null;
}

export interface ChampionShardSummary {
  totalShards: number;
  totalBlueEssence: number;
  duplicateShards: number;
  duplicateBlueEssence: number;
  uniqueChampions: number;
  ownedCosmeticShards: number;
  ownedCosmeticOrangeEssence: number;
  eternalsShards: number;
  eternalsOrangeEssence: number;
}

export interface DisenchantResult {
  ok: boolean;
  disenchantedCount: number;
  essenceGained: number;
  essenceType: 'BE' | 'OE';
  error?: string;
}

export interface CapsuleSummary {
  totalCapsules: number;
  uniqueTypes: number;
  names: string[];
}

export interface OpenCapsulesResult {
  ok: boolean;
  openedCount: number;
  error?: string;
}

export type FriendStatusTier = 'online' | 'away' | 'offline';

export interface FriendEntry {
  key: string;
  chatId: string;
  summonerId: number;
  displayName: string;
  riotId: string;
  groupName: string;
  availability: string;
  statusTier: FriendStatusTier;
}

export interface FriendsListSnapshot {
  friends: FriendEntry[];
  cached: boolean;
  syncedAt: string | null;
  accountName: string | null;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string;
  canSelfUpdate: boolean;
  error?: string;
}

export interface UpdateCheckStatus {
  state: 'checking' | 'done';
  manual: boolean;
  info?: UpdateInfo;
}

export interface ArenaDraftOffer {
  actionId: number;
  championIds: number[];
}

export const SPECIAL_CHAMPIONS = {
  NO_BAN: -1,
  BRAVERY: -3,
} as const;

export const NO_BAN_ENTRY: ChampionEntry = {
  id: SPECIAL_CHAMPIONS.NO_BAN,
  name: 'No Ban',
  key: 'NoBan',
  special: 'no-ban',
};

export const BRAVERY_ENTRY: ChampionEntry = {
  id: SPECIAL_CHAMPIONS.BRAVERY,
  name: 'Bravery',
  key: 'Bravery',
  special: 'bravery',
};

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
  onUpdateStatus: (cb: (status: UpdateCheckStatus) => void) => () => void;
  onDraftOffer: (cb: (offer: ArenaDraftOffer | null) => void) => () => void;
  windowMinimize: () => void;
  windowClose: () => void;
}

declare global {
  interface Window {
    arenaHelper?: ArenaHelperApi;
  }
}
