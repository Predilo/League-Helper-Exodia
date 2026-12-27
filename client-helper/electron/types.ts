export interface ChampionEntry {
  /** Positive integer for real champions; -1 for No Ban; -3 for Bravery */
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
  /** Used when mode === 'ranked' */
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
  /** Separate from Auto-Pick: shows 3 random open Arena champs + Bravery in Champ Select */
  draftPickEnabled: boolean;
  randomizePick: boolean;
  openExodiaOnPick: boolean;
  autoPlayAgain: boolean;
  soundEnabled: boolean;
  /** Only trigger auto-ban and auto-pick in Arena (queueId 1700 / mapId 30) */
  arenaOnly: boolean;
  /** Delay in ms before locking in ban/pick so you have a split-second to react */
  actionDelayMs: number;
  /** Arena Ban Priority list of champion IDs (-1 = No Ban) */
  banPriority: number[];
  /** Arena Pick Priority list of champion IDs (-3 = Bravery) */
  pickPriority: number[];
  /** ARAM Mayhem Pick/Bench priority list */
  aramMayhemPickPriority: number[];
  /** ARAM Pick/Bench priority list */
  aramPickPriority: number[];
  /** Ranked Solo/Duo lobby role preferences */
  rankedPrimaryRole: RankedPositionPreference;
  rankedSecondaryRole: RankedPositionPreference;
  /** Ranked Solo/Duo role-specific Ban & Pick priority lists */
  rankedRolePriorities: RankedRolePriorities;
  /** Saved local Ban + Pick priority presets */
  priorityPresets: PriorityPreset[];
  /** Saved friend names / Riot IDs for one-click Invite Squad */
  squadMembers: string[];
  /** Starred friend IDs (puuid or chat id) */
  starredFriends: string[];
  /** Auto-accept lobby invites from selected starred friends */
  autoAcceptInvitesEnabled: boolean;
  autoAcceptInviteFriends: string[];
  /** Auto-invite selected starred friends (when online) upon entering a lobby */
  autoInviteEnabled: boolean;
  autoInviteFriends: string[];
}

export type GameflowPhase =
  | 'Disconnected'
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'InProgress'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | 'Reconnect'
  | string;

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export interface ClientStatus {
  connected: boolean;
  summonerName: string | null;
  phase: GameflowPhase;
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
  /** Stable key: puuid if available, otherwise chat id */
  key: string;
  /** Chat resource id used for DELETE /lol-chat/v1/friends/{id} */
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

export interface ArenaDraftOffer {
  actionId: number;
  championIds: number[];
}

export const SPECIAL_CHAMPIONS = {
  NO_BAN: -1,
  BRAVERY: -3,
} as const;

export const DEFAULT_CONFIG: HelperConfig = {
  autoAccept: true,
  autoBanEnabled: false,
  autoPickEnabled: false,
  draftPickEnabled: false,
  randomizePick: false,
  openExodiaOnPick: false,
  autoPlayAgain: false,
  soundEnabled: true,
  arenaOnly: true,
  actionDelayMs: 600,
  banPriority: [SPECIAL_CHAMPIONS.NO_BAN],
  pickPriority: [SPECIAL_CHAMPIONS.BRAVERY],
  aramMayhemPickPriority: [],
  aramPickPriority: [],
  rankedPrimaryRole: 'MIDDLE',
  rankedSecondaryRole: 'TOP',
  rankedRolePriorities: createEmptyRankedRolePriorities(),
  priorityPresets: [],
  squadMembers: [],
  starredFriends: [],
  autoAcceptInvitesEnabled: false,
  autoAcceptInviteFriends: [],
  autoInviteEnabled: false,
  autoInviteFriends: [],
};
