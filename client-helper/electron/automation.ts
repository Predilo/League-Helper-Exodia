import https from 'node:https';
import { randomInt } from 'node:crypto';
import { LcuClient, discoverLcuCredentials } from './lcu';
import type { FriendsCacheStore } from './store';
import {
  buildMetaSrcArenaUrl,
  findMainExodiaBuilds,
  openUrlsInBrowserTabs,
} from './exodia';
import {
  ActivityLogEntry,
  ArenaDraftOffer,
  CapsuleSummary,
  ChampionShardSummary,
  ClientStatus,
  DisenchantResult,
  FriendEntry,
  FriendsListSnapshot,
  FriendStatusTier,
  GameflowPhase,
  HelperConfig,
  LobbyMode,
  OpenCapsulesResult,
  PriorityMode,
  RankedPositionPreference,
  RankedRole,
  SPECIAL_CHAMPIONS,
} from './types';

interface GameflowSession {
  gameData?: {
    queue?: {
      id?: number;
      gameMode?: string;
      name?: string;
      description?: string;
      shortName?: string;
      type?: string;
    };
  };
  map?: {
    id?: number;
    gameMode?: string;
    name?: string;
  };
}

interface ReadyCheckState {
  state?: string;
  playerResponse?: string;
}

interface ChampSelectAction {
  id: number;
  actorCellId: number;
  championId: number;
  type: 'ban' | 'pick' | 'ten_bans_reveal' | string;
  completed: boolean;
  isInProgress: boolean;
}

interface ChampSelectMember {
  cellId: number;
  championId: number;
  championPickIntent?: number;
  assignedPosition?: string;
}

interface BenchChampion {
  championId: number;
}

interface ChampSelectSession {
  localPlayerCellId: number;
  actions?: ChampSelectAction[][];
  bans?: {
    myTeamBans?: number[];
    theirTeamBans?: number[];
  };
  myTeam?: ChampSelectMember[];
  theirTeam?: ChampSelectMember[];
  benchEnabled?: boolean;
  benchChampions?: BenchChampion[];
}

interface SummonerInfo {
  gameName?: string;
  tagLine?: string;
  displayName?: string;
}

interface PlayerLootItem {
  lootId: string;
  type?: string;
  displayCategories?: string;
  itemStatus?: string;
  disenchantRecipeName?: string;
  count: number;
  disenchantValue: number;
  itemDesc?: string;
  localizedName?: string;
}

interface GameQueueInfo {
  id: number;
  name?: string;
  gameMode?: string;
  mapId?: number;
  queueAvailability?: string;
  type?: string;
  category?: string;
}

interface LootRecipe {
  recipeName: string;
  type?: string;
  slots?: Array<{ lootIds?: string[]; quantity?: number }>;
}

interface OpenableCapsule {
  lootId: string;
  name: string;
  count: number;
  recipeName: string;
}

interface ChatFriend {
  id?: string;
  pid?: string;
  summonerId?: number;
  puuid?: string;
  gameName?: string;
  gameTag?: string;
  name?: string;
  availability?: string;
  groupId?: number;
  groupName?: string;
}

interface ChatFriendGroup {
  id: number;
  name: string;
}

interface ReceivedInvitation {
  invitationId: string;
  fromSummonerId: number;
  state?: string;
  canAcceptInvitation?: boolean;
}

interface LobbySnapshot {
  localMember?: {
    allowedInviteOthers?: boolean;
    summonerId?: number;
  };
  members?: Array<{
    summonerId?: number;
  }>;
}

interface LiveClientAllGameData {
  activePlayer?: {
    riotIdGameName?: string;
    riotId?: string;
    summonerName?: string;
  };
  allPlayers?: Array<{
    championName?: string;
    riotIdGameName?: string;
    riotId?: string;
    summonerName?: string;
  }>;
}

const ARENA_QUEUE_IDS = new Set([1700, 1710, 1750]);
const ARAM_MAYHEM_QUEUE_IDS = new Set([2400, 3270]);
const ARAM_QUEUE_ID = 450;
const RANKED_SOLO_QUEUE_ID = 420;

const ASSIGNED_POSITION_MAP: Record<string, RankedRole> = {
  top: 'TOP',
  jungle: 'JUNGLE',
  middle: 'MIDDLE',
  mid: 'MIDDLE',
  bottom: 'BOTTOM',
  adc: 'BOTTOM',
  utility: 'UTILITY',
  support: 'UTILITY',
};

export class ArenaAutomationEngine {
  private lcu = new LcuClient();
  private config: HelperConfig;
  private status: ClientStatus = {
    connected: false,
    summonerName: null,
    phase: 'Disconnected',
    isArena: false,
    activeMode: null,
    queueId: null,
    mapId: null,
    lastAction: null,
  };

  private logs: ActivityLogEntry[] = [];
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  // Per-session guards
  private lastAcceptedAt = 0;
  private lastPlayAgainAt = 0;
  private lastBenchSwapAt = 0;
  private actionCooldownUntil = new Map<number, number>();
  private inFlightActionIds = new Set<number>();
  private failedActionAttempts = new Map<number, number>();
  private loggedArenaSkip = false;
  private loggedChampSelectActions = false;
  private pickableIds: Set<number> | null = null;
  private bannableIds: Set<number> | null = null;
  private exodiaOpenedForMatch = false;
  private pendingBraveryExodia = false;
  private lastLiveApiCheckAt = 0;
  private lastInviteCheckAt = 0;
  private autoInvitedThisLobby = false;
  private appliedRolesThisLobby = false;
  private acceptedInvitationIds = new Set<string>();
  private activeDraftOffer: ArenaDraftOffer | null = null;
  private draftOfferedActionIds = new Set<number>();
  private championNameLookup = new Map<number, string>();
  private championKeyLookup = new Map<number, string>();
  private liveAgent = new https.Agent({ rejectUnauthorized: false });

  private onStatusChange: (status: ClientStatus) => void;
  private onLog: (entry: ActivityLogEntry) => void;
  private onDraftOffer?: (offer: ArenaDraftOffer | null) => void;
  private friendsCache: FriendsCacheStore | null;

  constructor(
    initialConfig: HelperConfig,
    callbacks: {
      onStatusChange: (status: ClientStatus) => void;
      onLog: (entry: ActivityLogEntry) => void;
      onDraftOffer?: (offer: ArenaDraftOffer | null) => void;
    },
    friendsCache?: FriendsCacheStore
  ) {
    this.config = initialConfig;
    this.onStatusChange = callbacks.onStatusChange;
    this.onLog = callbacks.onLog;
    this.onDraftOffer = callbacks.onDraftOffer;
    this.friendsCache = friendsCache ?? null;
  }

  setChampionNames(entries: Array<{ id: number; name: string; key?: string }>) {
    this.championNameLookup.clear();
    this.championKeyLookup.clear();
    for (const entry of entries) {
      this.championNameLookup.set(entry.id, entry.name);
      if (entry.key) {
        this.championKeyLookup.set(entry.id, entry.key);
      }
    }
    this.championNameLookup.set(SPECIAL_CHAMPIONS.NO_BAN, 'No Ban');
    this.championNameLookup.set(SPECIAL_CHAMPIONS.BRAVERY, 'Bravery');
  }

  updateConfig(config: HelperConfig) {
    const rolesChanged =
      config.rankedPrimaryRole !== this.config.rankedPrimaryRole ||
      config.rankedSecondaryRole !== this.config.rankedSecondaryRole;
    this.config = config;
    if (
      rolesChanged &&
      this.status.connected &&
      this.status.phase === 'Lobby' &&
      this.status.activeMode === 'ranked'
    ) {
      void this.applyRankedPositionPreferences();
    }
  }

  getStatus(): ClientStatus {
    return { ...this.status };
  }

  getLogs(): ActivityLogEntry[] {
    return [...this.logs];
  }

  getActiveDraftOffer(): ArenaDraftOffer | null {
    return this.activeDraftOffer
      ? {
          actionId: this.activeDraftOffer.actionId,
          championIds: [...this.activeDraftOffer.championIds],
        }
      : null;
  }

  private emitDraftOffer(offer: ArenaDraftOffer | null) {
    this.activeDraftOffer = offer
      ? { actionId: offer.actionId, championIds: [...offer.championIds] }
      : null;
    this.onDraftOffer?.(this.getActiveDraftOffer());
  }

  async selectDraftChampion(
    actionId: number,
    championId: number
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.status.connected) {
      return { ok: false, error: 'League Client is not connected.' };
    }

    const ok = await this.lockAction(actionId, championId);
    if (!ok) {
      return {
        ok: false,
        error: `Could not lock in ${this.champLabel(championId)}. It may have just been taken or banned.`,
      };
    }

    this.emitDraftOffer(null);
    const msg = `Drafted ${this.champLabel(championId)}`;
    this.emitStatus({ lastAction: msg });
    this.addLog('success', msg);

    if (
      this.status.isArena &&
      this.config.openExodiaOnPick &&
      !this.exodiaOpenedForMatch
    ) {
      if (championId === SPECIAL_CHAMPIONS.BRAVERY) {
        if (!this.pendingBraveryExodia) {
          this.pendingBraveryExodia = true;
          this.addLog(
            'info',
            'Bravery locked — will open Exodia build once champion loads'
          );
        }
      } else if (championId > 0) {
        const name = this.championNameLookup.get(championId);
        const key = this.championKeyLookup.get(championId);
        void this.triggerExodiaLookup(
          [name, key].filter((v): v is string => Boolean(v)),
          this.champLabel(championId)
        );
      }
    }

    return { ok: true };
  }

  clearLogs() {
    this.logs = [];
  }

  async getChampionShardSummary(): Promise<ChampionShardSummary | null> {
    if (!this.status.connected) return null;
    const res = await this.lcu.request<PlayerLootItem[]>(
      'GET',
      '/lol-loot/v1/player-loot'
    );
    if (!res.ok || !Array.isArray(res.data)) return null;

    const shards = res.data.filter(
      (item) => item.type === 'CHAMPION_RENTAL' && item.count > 0
    );

    let totalShards = 0;
    let totalBlueEssence = 0;
    let duplicateShards = 0;
    let duplicateBlueEssence = 0;

    for (const shard of shards) {
      const value = Math.max(0, shard.disenchantValue || 0);
      totalShards += shard.count;
      totalBlueEssence += shard.count * value;
      if (shard.count > 1) {
        const extra = shard.count - 1;
        duplicateShards += extra;
        duplicateBlueEssence += extra * value;
      }
    }

    const ownedCosmetics = res.data.filter(
      (item) =>
        item.count > 0 &&
        item.itemStatus === 'OWNED' &&
        (item.type === 'SKIN_RENTAL' || item.type === 'WARD_SKIN_RENTAL')
    );

    let ownedCosmeticShards = 0;
    let ownedCosmeticOrangeEssence = 0;
    for (const item of ownedCosmetics) {
      const value = Math.max(0, item.disenchantValue || 0);
      ownedCosmeticShards += item.count;
      ownedCosmeticOrangeEssence += item.count * value;
    }

    const eternals = res.data.filter(
      (item) => item.count > 0 && item.type === 'STATSTONE_SHARD'
    );

    let eternalsShards = 0;
    let eternalsOrangeEssence = 0;
    for (const item of eternals) {
      const value = Math.max(0, item.disenchantValue || 0);
      eternalsShards += item.count;
      eternalsOrangeEssence += item.count * value;
    }

    return {
      totalShards,
      totalBlueEssence,
      duplicateShards,
      duplicateBlueEssence,
      uniqueChampions: shards.length,
      ownedCosmeticShards,
      ownedCosmeticOrangeEssence,
      eternalsShards,
      eternalsOrangeEssence,
    };
  }

  async disenchantLoot(
    mode: 'duplicates' | 'all' | 'owned-cosmetics' | 'eternals'
  ): Promise<DisenchantResult> {
    const essenceType: 'BE' | 'OE' =
      mode === 'duplicates' || mode === 'all' ? 'BE' : 'OE';

    if (!this.status.connected) {
      return {
        ok: false,
        disenchantedCount: 0,
        essenceGained: 0,
        essenceType,
        error: 'League Client is not connected.',
      };
    }

    const res = await this.lcu.request<PlayerLootItem[]>(
      'GET',
      '/lol-loot/v1/player-loot'
    );
    if (!res.ok || !Array.isArray(res.data)) {
      return {
        ok: false,
        disenchantedCount: 0,
        essenceGained: 0,
        essenceType,
        error: 'Could not read player loot from League Client.',
      };
    }

    const targets = res.data
      .filter((item) => {
        if (item.count <= 0) return false;
        if (mode === 'duplicates' || mode === 'all') {
          return item.type === 'CHAMPION_RENTAL';
        }
        if (mode === 'owned-cosmetics') {
          return (
            item.itemStatus === 'OWNED' &&
            (item.type === 'SKIN_RENTAL' || item.type === 'WARD_SKIN_RENTAL')
          );
        }
        return item.type === 'STATSTONE_SHARD';
      })
      .map((item) => ({
        lootId: item.lootId,
        recipeName: item.disenchantRecipeName || `${item.type}_disenchant`,
        qty: mode === 'duplicates' ? item.count - 1 : item.count,
        value: Math.max(0, item.disenchantValue || 0),
      }))
      .filter((t) => t.qty > 0);

    if (targets.length === 0) {
      return {
        ok: true,
        disenchantedCount: 0,
        essenceGained: 0,
        essenceType,
      };
    }

    let disenchantedCount = 0;
    let essenceGained = 0;

    for (const target of targets) {
      const craftRes = await this.lcu.request(
        'POST',
        `/lol-loot/v1/recipes/${encodeURIComponent(
          target.recipeName
        )}/craft?repeat=${target.qty}`,
        [target.lootId]
      );
      if (craftRes.ok) {
        disenchantedCount += target.qty;
        essenceGained += target.qty * target.value;
      }
      await new Promise((r) => setTimeout(r, 80));
    }

    const label =
      mode === 'duplicates'
        ? 'duplicate champion shards'
        : mode === 'all'
          ? 'champion shards'
          : mode === 'owned-cosmetics'
            ? 'owned skin/ward shards'
            : 'Eternals shards';

    const msg = `Disenchanted ${disenchantedCount} ${label} (+${essenceGained.toLocaleString()} ${essenceType})`;
    this.emitStatus({ lastAction: msg });
    this.addLog('success', msg);

    return {
      ok: true,
      disenchantedCount,
      essenceGained,
      essenceType,
    };
  }

  async restartClientUx(): Promise<{ ok: boolean; error?: string }> {
    if (!this.status.connected) {
      return { ok: false, error: 'League Client is not connected.' };
    }

    const res = await this.lcu.request('POST', '/riotclient/kill-and-restart-ux');
    if (res.ok) {
      const msg = 'Restarted League Client UX';
      this.emitStatus({ lastAction: msg });
      this.addLog('success', msg);
      return { ok: true };
    }

    return {
      ok: false,
      error: `Failed to restart UX (HTTP ${res.status}).`,
    };
  }

  private async applyRankedPositionPreferences(): Promise<boolean> {
    const firstPreference: RankedPositionPreference =
      this.config.rankedPrimaryRole || 'MIDDLE';
    const secondPreference: RankedPositionPreference | 'UNASSIGNED' =
      firstPreference === 'FILL'
        ? 'UNASSIGNED'
        : this.config.rankedSecondaryRole &&
            this.config.rankedSecondaryRole !== firstPreference
          ? this.config.rankedSecondaryRole
          : 'FILL';

    const res = await this.lcu.request(
      'PUT',
      '/lol-lobby/v2/lobby/members/localMember/position-preferences',
      { firstPreference, secondPreference }
    );
    if (res.ok) {
      const label =
        firstPreference === 'FILL'
          ? 'Fill'
          : `${firstPreference} / ${secondPreference}`;
      this.addLog('info', `Applied Ranked roles: ${label}`);
      return true;
    }
    return false;
  }

  async createLobby(
    mode: LobbyMode
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.status.connected) {
      return { ok: false, error: 'League Client is not connected.' };
    }

    if (mode === 'arena') {
      // Dynamically find the currently active PvP Arena queue (e.g., 1700 Arena or 1750 Arena 3x6)
      let arenaQueueId = 1700;
      let arenaLabel = 'Arena';
      const queuesRes = await this.lcu.request<GameQueueInfo[]>(
        'GET',
        '/lol-game-queues/v1/queues'
      );
      if (queuesRes.ok && Array.isArray(queuesRes.data)) {
        const activeArena = queuesRes.data.find(
          (q) =>
            q.queueAvailability === 'Available' &&
            q.category !== 'Custom' &&
            ((q.gameMode || '').toUpperCase() === 'CHERRY' ||
              (q.name || '').toLowerCase().includes('arena'))
        );
        if (activeArena) {
          arenaQueueId = activeArena.id;
          arenaLabel = activeArena.name || 'Arena';
        }
      }

      const res = await this.lcu.request('POST', '/lol-lobby/v2/lobby', {
        queueId: arenaQueueId,
      });
      if (res.ok) {
        const msg = `Created ${arenaLabel} lobby`;
        this.emitStatus({ lastAction: msg });
        this.addLog('success', msg);
        return { ok: true };
      }
      return {
        ok: false,
        error: `Could not create ${arenaLabel} lobby (HTTP ${res.status}).`,
      };
    }

    if (mode === 'aram-mayhem') {
      const candidates: Array<{ id: number; label: string }> = [];
      const queuesRes = await this.lcu.request<GameQueueInfo[]>(
        'GET',
        '/lol-game-queues/v1/queues'
      );
      if (queuesRes.ok && Array.isArray(queuesRes.data)) {
        const pvpMayhem = queuesRes.data
          .filter(
            (q) =>
              q.queueAvailability === 'Available' &&
              q.category !== 'Custom' &&
              q.id !== 3270 &&
              ((q.gameMode || '').toUpperCase() === 'KIWI' ||
                (q.name || '').toLowerCase().includes('mayhem'))
          )
          .sort((a, b) => {
            // Prefer queueId 2400 and named PvP queues first
            if (a.id === 2400) return -1;
            if (b.id === 2400) return 1;
            const aNamed = a.name ? 0 : 1;
            const bNamed = b.name ? 0 : 1;
            return aNamed - bNamed;
          });

        for (const q of pvpMayhem) {
          candidates.push({ id: q.id, label: q.name || 'ARAM Mayhem' });
        }
      }

      if (!candidates.some((c) => c.id === 2400)) {
        candidates.push({ id: 2400, label: 'ARAM Mayhem' });
      }

      let lastStatus = 0;
      for (const candidate of candidates) {
        const res = await this.lcu.request('POST', '/lol-lobby/v2/lobby', {
          queueId: candidate.id,
        });
        if (res.ok) {
          const msg = `Created ${candidate.label} lobby`;
          this.emitStatus({ lastAction: msg });
          this.addLog('success', msg);
          return { ok: true };
        }
        lastStatus = res.status;
      }

      return {
        ok: false,
        error: `Could not create ARAM Mayhem lobby (HTTP ${lastStatus}). Queue may not be active.`,
      };
    }

    if (mode === 'aram') {
      const res = await this.lcu.request('POST', '/lol-lobby/v2/lobby', {
        queueId: ARAM_QUEUE_ID,
      });
      if (res.ok) {
        const msg = 'Created ARAM lobby';
        this.emitStatus({ lastAction: msg });
        this.addLog('success', msg);
        return { ok: true };
      }
      return {
        ok: false,
        error: `Could not create ARAM lobby (HTTP ${res.status}).`,
      };
    }

    if (mode === 'ranked') {
      const res = await this.lcu.request('POST', '/lol-lobby/v2/lobby', {
        queueId: RANKED_SOLO_QUEUE_ID,
      });
      if (res.ok) {
        await new Promise((r) => setTimeout(r, 250));
        await this.applyRankedPositionPreferences();
        this.appliedRolesThisLobby = true;
        const msg = 'Created Ranked Solo/Duo lobby';
        this.emitStatus({ lastAction: msg });
        this.addLog('success', msg);
        return { ok: true };
      }
      return {
        ok: false,
        error: `Could not create Ranked Solo/Duo lobby (HTTP ${res.status}).`,
      };
    }

    return { ok: false, error: 'Unsupported lobby mode.' };
  }

  async inviteSquad(): Promise<{
    ok: boolean;
    invitedCount: number;
    error?: string;
  }> {
    if (!this.status.connected) {
      return {
        ok: false,
        invitedCount: 0,
        error: 'League Client is not connected.',
      };
    }

    const targets = this.config.squadMembers
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (targets.length === 0) {
      return {
        ok: false,
        invitedCount: 0,
        error: 'Add at least one friend name to your squad list first.',
      };
    }

    const friendsRes = await this.lcu.request<ChatFriend[]>(
      'GET',
      '/lol-chat/v1/friends'
    );
    if (!friendsRes.ok || !Array.isArray(friendsRes.data)) {
      return {
        ok: false,
        invitedCount: 0,
        error: 'Could not read your League friend list.',
      };
    }

    const invites: Array<{ toSummonerId: number }> = [];
    for (const friend of friendsRes.data) {
      if (!friend.summonerId) continue;
      const fullRiotId =
        friend.gameName && friend.gameTag
          ? `${friend.gameName}#${friend.gameTag}`.toLowerCase()
          : '';
      const gameName = (friend.gameName ?? '').toLowerCase();
      const displayName = (friend.name ?? '').toLowerCase();

      const matched = targets.some(
        (t) => t === fullRiotId || t === gameName || t === displayName
      );
      if (matched) {
        invites.push({ toSummonerId: friend.summonerId });
      }
    }

    if (invites.length === 0) {
      return {
        ok: false,
        invitedCount: 0,
        error: 'No matching friends found in your League friend list.',
      };
    }

    const invRes = await this.lcu.request(
      'POST',
      '/lol-lobby/v2/lobby/invitations',
      invites
    );
    if (invRes.ok) {
      const msg = `Invited ${invites.length} squad member${
        invites.length === 1 ? '' : 's'
      }`;
      this.emitStatus({ lastAction: msg });
      this.addLog('success', msg);
      return { ok: true, invitedCount: invites.length };
    }

    return {
      ok: false,
      invitedCount: 0,
      error: `Could not send invites (HTTP ${invRes.status}). Make sure you are in a lobby.`,
    };
  }

  async leaveLobby(): Promise<{ ok: boolean; error?: string }> {
    if (!this.status.connected) {
      return { ok: false, error: 'League Client is not connected.' };
    }

    const res = await this.lcu.request('DELETE', '/lol-lobby/v2/lobby');
    if (res.ok) {
      const msg = 'Left lobby';
      this.emitStatus({ lastAction: msg });
      this.addLog('success', msg);
      return { ok: true };
    }

    return {
      ok: false,
      error:
        res.status === 404
          ? 'You are not currently in a lobby.'
          : `Could not leave lobby (HTTP ${res.status}).`,
    };
  }

  private mapStatusTier(availability?: string): FriendStatusTier {
    const a = (availability || 'offline').toLowerCase();
    if (a === 'chat' || a === 'dnd') return 'online';
    if (a === 'away' || a === 'mobile') return 'away';
    return 'offline';
  }

  async getFriends(): Promise<FriendsListSnapshot> {
    const cachedFallback = (): FriendsListSnapshot =>
      this.friendsCache?.getSnapshot() ?? {
        friends: [],
        cached: true,
        syncedAt: null,
        accountName: null,
      };

    if (!this.status.connected) {
      return cachedFallback();
    }

    const [friendsRes, groupsRes] = await Promise.all([
      this.lcu.request<ChatFriend[]>('GET', '/lol-chat/v1/friends'),
      this.lcu.request<ChatFriendGroup[]>('GET', '/lol-chat/v1/friend-groups'),
    ]);

    if (!friendsRes.ok || !Array.isArray(friendsRes.data)) {
      return cachedFallback();
    }

    const groupMap = new Map<number, string>();
    if (groupsRes.ok && Array.isArray(groupsRes.data)) {
      for (const g of groupsRes.data) {
        groupMap.set(g.id, g.name);
      }
    }

    const entries: FriendEntry[] = [];
    for (const f of friendsRes.data) {
      const chatId = f.id || f.pid || '';
      const key = f.puuid || chatId || String(f.summonerId ?? '');
      if (!key) continue;

      const displayName = f.gameName || f.name || 'Unknown';
      const riotId =
        f.gameName && f.gameTag
          ? `${f.gameName}#${f.gameTag}`
          : displayName;
      const groupName =
        f.groupName ||
        (f.groupId !== undefined ? groupMap.get(f.groupId) : undefined) ||
        'General';

      entries.push({
        key,
        chatId,
        summonerId: f.summonerId ?? 0,
        displayName,
        riotId,
        groupName,
        availability: f.availability || 'offline',
        statusTier: this.mapStatusTier(f.availability),
      });
    }

    // Avoid overwriting a populated cache if LCU chat service is still warming up
    const existingCache = this.friendsCache?.getSnapshot();
    let syncedAt = existingCache?.syncedAt ?? null;
    if (
      this.friendsCache &&
      (entries.length > 0 || !existingCache || existingCache.friends.length === 0)
    ) {
      syncedAt = this.friendsCache.saveFriends(entries, this.status.summonerName);
    } else if (entries.length === 0 && existingCache && existingCache.friends.length > 0) {
      return existingCache;
    }

    return {
      friends: entries,
      cached: false,
      syncedAt,
      accountName: this.status.summonerName,
    };
  }

  async removeFriend(
    chatId: string,
    label?: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.status.connected) {
      return { ok: false, error: 'League Client is not connected.' };
    }
    if (!chatId) {
      return { ok: false, error: 'Missing friend identifier.' };
    }

    const res = await this.lcu.request(
      'DELETE',
      `/lol-chat/v1/friends/${encodeURIComponent(chatId)}`
    );
    if (res.ok) {
      this.friendsCache?.removeByChatId(chatId);
      const msg = `Removed ${label || 'friend'} from friend list`;
      this.emitStatus({ lastAction: msg });
      this.addLog('warn', msg);
      return { ok: true };
    }

    return {
      ok: false,
      error: `Could not remove friend (HTTP ${res.status}).`,
    };
  }

  private async findOpenableCapsules(): Promise<OpenableCapsule[] | null> {
    if (!this.status.connected) return null;
    const res = await this.lcu.request<PlayerLootItem[]>(
      'GET',
      '/lol-loot/v1/player-loot'
    );
    if (!res.ok || !Array.isArray(res.data)) return null;

    const chestItems = res.data.filter(
      (item) =>
        item.count > 0 &&
        (item.type === 'CHEST' || item.displayCategories === 'CHEST')
    );

    const openable: OpenableCapsule[] = [];
    for (const item of chestItems) {
      const recipesRes = await this.lcu.request<LootRecipe[]>(
        'GET',
        `/lol-loot/v1/recipes/initial-item/${encodeURIComponent(item.lootId)}`
      );
      if (!recipesRes.ok || !Array.isArray(recipesRes.data)) continue;

      // Single-slot OPEN recipe = opens directly without needing a key
      const openRecipe = recipesRes.data.find(
        (r) =>
          (r.slots?.length ?? 0) === 1 &&
          (r.type === 'OPEN' || r.recipeName.toUpperCase().includes('OPEN'))
      );

      if (openRecipe) {
        openable.push({
          lootId: item.lootId,
          name: item.localizedName || item.itemDesc || item.lootId,
          count: item.count,
          recipeName: openRecipe.recipeName,
        });
      }
    }

    return openable;
  }

  async getCapsuleSummary(): Promise<CapsuleSummary | null> {
    const items = await this.findOpenableCapsules();
    if (!items) return null;

    const totalCapsules = items.reduce((sum, i) => sum + i.count, 0);
    return {
      totalCapsules,
      uniqueTypes: items.length,
      names: items.map((i) => i.name),
    };
  }

  async openAllCapsules(): Promise<OpenCapsulesResult> {
    if (!this.status.connected) {
      return {
        ok: false,
        openedCount: 0,
        error: 'League Client is not connected.',
      };
    }

    const items = await this.findOpenableCapsules();
    if (!items) {
      return {
        ok: false,
        openedCount: 0,
        error: 'Could not read capsules from League Client.',
      };
    }

    if (items.length === 0) {
      return { ok: true, openedCount: 0 };
    }

    let openedCount = 0;
    for (const item of items) {
      const craftRes = await this.lcu.request(
        'POST',
        `/lol-loot/v1/recipes/${encodeURIComponent(
          item.recipeName
        )}/craft?repeat=${item.count}`,
        [item.lootId]
      );
      if (craftRes.ok) {
        openedCount += item.count;
      }
      await new Promise((r) => setTimeout(r, 120));
    }

    const msg = `Opened ${openedCount} capsule${openedCount === 1 ? '' : 's'} & orb${
      openedCount === 1 ? '' : 's'
    }`;
    this.emitStatus({ lastAction: msg });
    this.addLog('success', msg);

    return { ok: true, openedCount };
  }

  start() {
    if (this.timer) return;
    this.addLog('info', 'Watching for League of Legends client...');
    this.scheduleNext(200);
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.tick();
    }, ms);
  }

  private addLog(level: ActivityLogEntry['level'], message: string) {
    const entry: ActivityLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      level,
      message,
    };
    this.logs = [entry, ...this.logs].slice(0, 60);
    this.onLog(entry);
  }

  private emitStatus(patch: Partial<ClientStatus>) {
    const next: ClientStatus = { ...this.status, ...patch };
    const changed =
      next.connected !== this.status.connected ||
      next.summonerName !== this.status.summonerName ||
      next.phase !== this.status.phase ||
      next.isArena !== this.status.isArena ||
      next.queueId !== this.status.queueId ||
      next.mapId !== this.status.mapId ||
      next.lastAction !== this.status.lastAction;

    this.status = next;
    if (changed) {
      this.onStatusChange(this.getStatus());
    }
  }

  private champLabel(id: number): string {
    if (id === SPECIAL_CHAMPIONS.NO_BAN) return 'No Ban';
    if (id === SPECIAL_CHAMPIONS.BRAVERY) return 'Bravery';
    return this.championNameLookup.get(id) ?? `Champion #${id}`;
  }

  private async tick() {
    if (this.ticking) return;
    this.ticking = true;

    try {
      if (!this.status.connected) {
        await this.tryConnect();
        this.scheduleNext(this.status.connected ? 600 : 2500);
        return;
      }

      const phaseRes = await this.lcu.request<GameflowPhase>(
        'GET',
        '/lol-gameflow/v1/gameflow-phase'
      );

      if (!phaseRes.ok || typeof phaseRes.data !== 'string') {
        this.handleDisconnect();
        this.scheduleNext(2500);
        return;
      }

      const prevPhase = this.status.phase;
      const phase = phaseRes.data;

      if (phase !== prevPhase) {
        if (prevPhase === 'ChampSelect') {
          this.resetChampSelectState();
        }
        if (prevPhase === 'Lobby' || phase !== 'Lobby') {
          this.autoInvitedThisLobby = false;
          this.appliedRolesThisLobby = false;
        }
        if (
          phase === 'None' ||
          phase === 'Lobby' ||
          phase === 'Matchmaking' ||
          phase === 'ReadyCheck' ||
          phase === 'EndOfGame'
        ) {
          this.exodiaOpenedForMatch = false;
          this.pendingBraveryExodia = false;
        }
        this.addLog('info', `Phase: ${phase}`);
      }

      if (
        phase === 'Lobby' ||
        phase === 'Matchmaking' ||
        phase === 'ReadyCheck' ||
        phase === 'ChampSelect'
      ) {
        await this.refreshGameflowSession(phase);
      } else {
        this.emitStatus({
          phase,
          isArena: false,
          activeMode: null,
          queueId: null,
          mapId: null,
        });
      }

      if (
        phase === 'Lobby' &&
        this.status.activeMode === 'ranked' &&
        !this.appliedRolesThisLobby
      ) {
        this.appliedRolesThisLobby = true;
        await this.applyRankedPositionPreferences();
      }

      if (phase === 'ReadyCheck' && this.config.autoAccept) {
        await this.handleReadyCheck();
      } else if (phase === 'ChampSelect') {
        await this.handleChampSelect();
      } else if (phase === 'InProgress') {
        await this.handleInGameBraveryExodia();
      } else if (
        (phase === 'EndOfGame' || phase === 'PreEndOfGame') &&
        this.config.autoPlayAgain
      ) {
        await this.handleAutoPlayAgain(phase);
      }

      if (phase === 'None' || phase === 'Lobby') {
        await this.handleFriendAutomations(phase);
      }

      const nextInterval =
        phase === 'ReadyCheck' || phase === 'ChampSelect' ? 400 : 1000;
      this.scheduleNext(nextInterval);
    } finally {
      this.ticking = false;
    }
  }

  private async tryConnect() {
    const creds = await discoverLcuCredentials();
    if (!creds) return;

    this.lcu.setCredentials(creds);
    const summonerRes = await this.lcu.request<SummonerInfo>(
      'GET',
      '/lol-summoner/v1/current-summoner'
    );

    if (!summonerRes.ok) {
      this.lcu.setCredentials(null);
      return;
    }

    const s = summonerRes.data;
    const summonerName =
      s?.gameName && s?.tagLine
        ? `${s.gameName}#${s.tagLine}`
        : s?.displayName || 'Connected Summoner';

    this.emitStatus({
      connected: true,
      summonerName,
      phase: 'None',
    });
    this.addLog('success', `Connected as ${summonerName}`);

    // Warm the offline friends cache shortly after client connection
    setTimeout(() => {
      if (this.status.connected) {
        void this.getFriends();
      }
    }, 2000);
  }

  private handleDisconnect() {
    this.lcu.setCredentials(null);
    this.resetChampSelectState();
    this.emitStatus({
      connected: false,
      summonerName: null,
      phase: 'Disconnected',
      isArena: false,
      activeMode: null,
      queueId: null,
      mapId: null,
    });
    this.addLog('warn', 'League Client disconnected.');
  }

  private resetChampSelectState() {
    this.actionCooldownUntil.clear();
    this.inFlightActionIds.clear();
    this.failedActionAttempts.clear();
    this.loggedArenaSkip = false;
    this.loggedChampSelectActions = false;
    this.pickableIds = null;
    this.bannableIds = null;
    this.draftOfferedActionIds.clear();
    if (this.activeDraftOffer) {
      this.emitDraftOffer(null);
    }
  }

  private async refreshGameflowSession(phase: GameflowPhase) {
    const sessionRes = await this.lcu.request<GameflowSession>(
      'GET',
      '/lol-gameflow/v1/session'
    );
    if (!sessionRes.ok || !sessionRes.data) {
      this.emitStatus({ phase });
      return;
    }

    const queue = sessionRes.data.gameData?.queue;
    const map = sessionRes.data.map;
    const queueId = queue?.id ?? null;
    const mapId = map?.id ?? null;

    const modeTokens = [
      queue?.gameMode,
      queue?.name,
      queue?.description,
      queue?.shortName,
      queue?.type,
      map?.gameMode,
      map?.name,
    ]
      .filter((v): v is string => typeof v === 'string')
      .join(' ')
      .toUpperCase();

    const isArena =
      (queueId !== null && ARENA_QUEUE_IDS.has(queueId)) ||
      mapId === 30 ||
      modeTokens.includes('CHERRY') ||
      modeTokens.includes('ARENA');

    const isAramMayhem =
      !isArena &&
      ((queueId !== null && ARAM_MAYHEM_QUEUE_IDS.has(queueId)) ||
        modeTokens.includes('KIWI') ||
        modeTokens.includes('MAYHEM'));

    const isAram =
      !isArena &&
      !isAramMayhem &&
      (queueId === ARAM_QUEUE_ID || modeTokens.includes('ARAM'));

    const isRankedSolo = queueId === RANKED_SOLO_QUEUE_ID;

    const activeMode: PriorityMode | null = isArena
      ? 'arena'
      : isAramMayhem
        ? 'aram-mayhem'
        : isAram
          ? 'aram'
          : isRankedSolo
            ? 'ranked'
            : null;

    this.emitStatus({ phase, queueId, mapId, isArena, activeMode });
  }

  private async handleReadyCheck() {
    const now = Date.now();
    if (now - this.lastAcceptedAt < 3000) return;

    const rcRes = await this.lcu.request<ReadyCheckState>(
      'GET',
      '/lol-matchmaking/v1/ready-check'
    );
    if (!rcRes.ok || !rcRes.data) return;

    if (
      rcRes.data.state === 'InProgress' &&
      rcRes.data.playerResponse === 'None'
    ) {
      const acceptRes = await this.lcu.request(
        'POST',
        '/lol-matchmaking/v1/ready-check/accept'
      );
      if (acceptRes.ok) {
        this.lastAcceptedAt = now;
        const msg = 'Auto-accepted ready check';
        this.emitStatus({ lastAction: msg });
        this.addLog('success', msg);
      }
    }
  }

  private async handleAutoPlayAgain(phase: GameflowPhase) {
    const now = Date.now();
    if (now - this.lastPlayAgainAt < 4000) return;

    // On PreEndOfGame, give the client a brief moment before skipping
    if (phase === 'PreEndOfGame') {
      await new Promise((r) => setTimeout(r, 900));
    }

    const res = await this.lcu.request('POST', '/lol-lobby/v2/play-again');
    if (res.ok) {
      this.lastPlayAgainAt = Date.now();
      const msg = 'Returned to lobby (Auto Play Again)';
      this.emitStatus({ lastAction: msg });
      this.addLog('success', msg);
    }
  }

  private async handleFriendAutomations(phase: GameflowPhase) {
    const now = Date.now();
    if (now - this.lastInviteCheckAt < 2000) return;
    this.lastInviteCheckAt = now;

    const starredSet = new Set(this.config.starredFriends);
    if (starredSet.size === 0) return;

    const wantAccept =
      this.config.autoAcceptInvitesEnabled &&
      this.config.autoAcceptInviteFriends.some((k) => starredSet.has(k));
    const wantInvite =
      phase === 'Lobby' &&
      !this.autoInvitedThisLobby &&
      this.config.autoInviteEnabled &&
      this.config.autoInviteFriends.some((k) => starredSet.has(k));

    if (!wantAccept && !wantInvite) return;

    const snapshot = await this.getFriends();
    const friends = snapshot.friends;
    if (friends.length === 0) return;

    if (wantAccept) {
      const allowedKeys = new Set(
        this.config.autoAcceptInviteFriends.filter((k) => starredSet.has(k))
      );
      const allowedSummonerIds = new Map<number, string>();
      for (const f of friends) {
        if (allowedKeys.has(f.key) && f.summonerId > 0) {
          allowedSummonerIds.set(f.summonerId, f.displayName);
        }
      }

      if (allowedSummonerIds.size > 0) {
        const invRes = await this.lcu.request<ReceivedInvitation[]>(
          'GET',
          '/lol-lobby/v2/received-invitations'
        );
        if (invRes.ok && Array.isArray(invRes.data)) {
          for (const inv of invRes.data) {
            if (
              inv.state === 'Pending' &&
              inv.canAcceptInvitation !== false &&
              !this.acceptedInvitationIds.has(inv.invitationId) &&
              allowedSummonerIds.has(inv.fromSummonerId)
            ) {
              const acceptRes = await this.lcu.request(
                'POST',
                `/lol-lobby/v2/received-invitations/${encodeURIComponent(
                  inv.invitationId
                )}/accept`
              );
              if (acceptRes.ok) {
                this.acceptedInvitationIds.add(inv.invitationId);
                const fromName =
                  allowedSummonerIds.get(inv.fromSummonerId) ?? 'friend';
                const msg = `Auto-accepted lobby invite from ${fromName}`;
                this.emitStatus({ lastAction: msg });
                this.addLog('success', msg);
                break;
              }
            }
          }
        }
      }
    }

    if (wantInvite && !snapshot.cached) {
      const lobbyRes = await this.lcu.request<LobbySnapshot>(
        'GET',
        '/lol-lobby/v2/lobby'
      );
      if (!lobbyRes.ok || !lobbyRes.data) return;
      if (!lobbyRes.data.localMember?.allowedInviteOthers) return;

      const existingIds = new Set(
        (lobbyRes.data.members ?? [])
          .map((m) => m.summonerId)
          .filter((id): id is number => typeof id === 'number')
      );

      const targetKeys = new Set(
        this.config.autoInviteFriends.filter((k) => starredSet.has(k))
      );

      // Only auto-invite friends who are strictly Online ('chat') and not already in lobby
      const toInvite = friends.filter(
        (f) =>
          targetKeys.has(f.key) &&
          f.summonerId > 0 &&
          f.availability.toLowerCase() === 'chat' &&
          !existingIds.has(f.summonerId)
      );

      this.autoInvitedThisLobby = true;

      if (toInvite.length > 0) {
        const invRes = await this.lcu.request(
          'POST',
          '/lol-lobby/v2/lobby/invitations',
          toInvite.map((f) => ({ toSummonerId: f.summonerId }))
        );
        if (invRes.ok) {
          const names = toInvite.map((f) => f.displayName).join(', ');
          const msg = `Auto-invited ${names}`;
          this.emitStatus({ lastAction: msg });
          this.addLog('success', msg);
        }
      }
    }
  }

  private async refreshPool(kind: 'ban' | 'pick') {
    if (kind === 'pick') {
      if (!this.pickableIds || this.pickableIds.size === 0) {
        const pickRes = await this.lcu.request<number[]>(
          'GET',
          '/lol-champ-select/v1/pickable-champion-ids'
        );
        if (pickRes.ok && Array.isArray(pickRes.data) && pickRes.data.length > 0) {
          this.pickableIds = new Set(pickRes.data);
        }
      }
    } else {
      if (!this.bannableIds || this.bannableIds.size === 0) {
        const banRes = await this.lcu.request<number[]>(
          'GET',
          '/lol-champ-select/v1/bannable-champion-ids'
        );
        if (banRes.ok && Array.isArray(banRes.data) && banRes.data.length > 0) {
          this.bannableIds = new Set(banRes.data);
        }
      }
    }
  }

  private resolveAssignedRankedRole(session: ChampSelectSession): RankedRole | null {
    const me = (session.myTeam ?? []).find(
      (m) => m.cellId === session.localPlayerCellId
    );
    const raw = (me?.assignedPosition || '').trim().toLowerCase();
    if (raw && ASSIGNED_POSITION_MAP[raw]) {
      return ASSIGNED_POSITION_MAP[raw];
    }
    if (this.config.rankedPrimaryRole && this.config.rankedPrimaryRole !== 'FILL') {
      return this.config.rankedPrimaryRole;
    }
    return null;
  }

  private async handleAramBenchTake(
    session: ChampSelectSession,
    pickList: number[]
  ) {
    if (!this.config.autoPickEnabled || pickList.length === 0) return;
    if (!session.benchEnabled || !Array.isArray(session.benchChampions)) return;

    const now = Date.now();
    if (now - this.lastBenchSwapAt < 1000) return;

    const me = (session.myTeam ?? []).find(
      (m) => m.cellId === session.localPlayerCellId
    );
    const currentChampId = me?.championId ?? 0;
    const currentRank =
      currentChampId > 0 ? pickList.indexOf(currentChampId) : -1;

    const benchIds = new Set(
      session.benchChampions
        .map((b) => b.championId)
        .filter((id) => typeof id === 'number' && id > 0)
    );
    if (benchIds.size === 0) return;

    // Pick the highest-priority champion on the bench that outranks our current champ
    const limit = currentRank === -1 ? pickList.length : currentRank;
    for (let i = 0; i < limit; i++) {
      const targetId = pickList[i];
      if (targetId <= 0 || !benchIds.has(targetId)) continue;

      this.lastBenchSwapAt = now;
      const swapRes = await this.lcu.request(
        'POST',
        `/lol-champ-select/v1/session/bench/swap/${targetId}`
      );
      if (swapRes.ok) {
        const msg = `Took ${this.champLabel(targetId)} from ARAM bench`;
        this.emitStatus({ lastAction: msg });
        this.addLog('success', msg);
      }
      return;
    }
  }

  private async handleChampSelect() {
    if (
      !this.config.autoBanEnabled &&
      !this.config.autoPickEnabled &&
      !this.config.draftPickEnabled
    ) {
      return;
    }

    const activeMode = this.status.activeMode;

    if (this.config.arenaOnly && !this.status.isArena) {
      if (!this.loggedArenaSkip) {
        this.loggedArenaSkip = true;
        this.addLog(
          'info',
          `Skipped champ select (Arena Only active; queueId=${this.status.queueId ?? '?'}, mapId=${this.status.mapId ?? '?'})`
        );
      }
      return;
    }

    const sessionRes = await this.lcu.request<ChampSelectSession>(
      'GET',
      '/lol-champ-select/v1/session'
    );
    if (!sessionRes.ok || !sessionRes.data) return;

    const session = sessionRes.data;
    const localCellId = session.localPlayerCellId;

    // ARAM & ARAM Mayhem are Pick (Bench Take) only
    if (activeMode === 'aram-mayhem' || activeMode === 'aram') {
      const aramList =
        activeMode === 'aram-mayhem'
          ? this.config.aramMayhemPickPriority
          : this.config.aramPickPriority;
      await this.handleAramBenchTake(session, aramList);
      return;
    }

    // Resolve mode-specific Ban & Pick priority lists
    let activeBanList = this.config.banPriority;
    let activePickList = this.config.pickPriority;
    const allowBravery = activeMode === 'arena' || activeMode === null;
    let roleLabel = '';

    if (activeMode === 'ranked') {
      const role = this.resolveAssignedRankedRole(session);
      if (role) {
        activeBanList = this.config.rankedRolePriorities[role]?.banPriority ?? [];
        activePickList = this.config.rankedRolePriorities[role]?.pickPriority ?? [];
        roleLabel = ` · ${role}`;
      } else {
        activeBanList = [];
        activePickList = [];
      }
    }

    const flatActions = (session.actions ?? []).flat();

    const bannedIds = new Set<number>();
    const pickedIds = new Set<number>();
    const teammateProtectedIds = new Set<number>();
    const teammateCellIds = new Set<number>();

    for (const id of session.bans?.myTeamBans ?? []) {
      if (id > 0) bannedIds.add(id);
    }
    for (const id of session.bans?.theirTeamBans ?? []) {
      if (id > 0) bannedIds.add(id);
    }

    // Track teammates' locked or hovered champions so we never ban or duplicate them
    for (const member of session.myTeam ?? []) {
      if (member.cellId !== localCellId) {
        teammateCellIds.add(member.cellId);
        if (member.championId > 0) {
          pickedIds.add(member.championId);
          teammateProtectedIds.add(member.championId);
        }
        if (member.championPickIntent && member.championPickIntent > 0) {
          pickedIds.add(member.championPickIntent);
          teammateProtectedIds.add(member.championPickIntent);
        }
      }
    }

    for (const act of flatActions) {
      if (act.championId > 0) {
        if (act.completed && act.type === 'ban') {
          bannedIds.add(act.championId);
        }
        if (act.type === 'pick') {
          if (act.completed) pickedIds.add(act.championId);
          if (teammateCellIds.has(act.actorCellId)) {
            teammateProtectedIds.add(act.championId);
          }
        }
      }
    }

    const now = Date.now();
    const myActiveActions = flatActions.filter(
      (a) => a.actorCellId === localCellId && a.isInProgress && !a.completed
    );

    if (!this.loggedChampSelectActions && flatActions.length > 0) {
      this.loggedChampSelectActions = true;
      const summary = myActiveActions
        .map((a) => `${a.type}#${a.id}`)
        .join(', ');
      this.addLog(
        'info',
        `ChampSelect ready (${activeMode ?? 'default'}${roleLabel}, cell=${localCellId}, active=[${summary || 'waiting'}])`
      );
    }

    for (const action of myActiveActions) {
      if (this.inFlightActionIds.has(action.id)) continue;

      const cooldownUntil = this.actionCooldownUntil.get(action.id) ?? 0;
      if (now < cooldownUntil) continue;

      const attempts = this.failedActionAttempts.get(action.id) ?? 0;
      if (attempts >= 8) continue;

      const actionType = (action.type || '').toLowerCase();
      const isBanAction =
        actionType.includes('ban') && !actionType.includes('reveal');
      const isPickAction = actionType.includes('pick');

      if (isBanAction && this.config.autoBanEnabled) {
        const candidates = this.getBanCandidates(
          activeBanList,
          bannedIds,
          teammateProtectedIds
        );
        if (candidates.length > 0) {
          await this.executeWithFallback(action.id, 'ban', candidates);
        }
      } else if (
        isPickAction &&
        this.config.draftPickEnabled &&
        this.status.isArena
      ) {
        await this.refreshPool('pick');
        const realArenaPool = Array.from(
          new Set(this.config.pickPriority.filter((id) => id > 0))
        );
        if (realArenaPool.length >= 10) {
          const openPool = realArenaPool.filter((id) => {
            if (bannedIds.has(id) || pickedIds.has(id) || teammateProtectedIds.has(id)) {
              return false;
            }
            if (
              this.pickableIds &&
              this.pickableIds.size > 0 &&
              !this.pickableIds.has(id)
            ) {
              return false;
            }
            return true;
          });

          if (!this.draftOfferedActionIds.has(action.id)) {
            const shuffled = this.cryptoShuffle(openPool);
            const offered = shuffled.slice(0, 3);
            this.draftOfferedActionIds.add(action.id);
            this.emitDraftOffer({
              actionId: action.id,
              championIds: offered,
            });
            const labels = offered.map((id) => this.champLabel(id)).join(', ');
            this.addLog(
              'info',
              `Arena Draft 3 ready: ${labels || 'Bravery only'}`
            );
          } else if (
            this.activeDraftOffer &&
            this.activeDraftOffer.actionId === action.id
          ) {
            // Live-replace any offered champion that was banned or picked/hovered by a teammate
            const openSet = new Set(openPool);
            const stillValid = this.activeDraftOffer.championIds.filter((id) =>
              openSet.has(id)
            );
            if (stillValid.length !== this.activeDraftOffer.championIds.length) {
              const used = new Set(stillValid);
              const replacements = this.cryptoShuffle(
                openPool.filter((id) => !used.has(id))
              );
              const nextOffered = [...stillValid];
              while (nextOffered.length < 3 && replacements.length > 0) {
                nextOffered.push(replacements.shift()!);
              }
              this.emitDraftOffer({
                actionId: action.id,
                championIds: nextOffered,
              });
            }
          }
        }
      } else if (isPickAction && this.config.autoPickEnabled) {
        await this.refreshPool('pick');
        const candidates = this.getPickCandidates(
          activePickList,
          bannedIds,
          pickedIds,
          allowBravery
        );
        // If one of our candidates is already hovered, prioritize locking it in first (only when not randomizing)
        if (
          !this.config.randomizePick &&
          action.championId !== 0 &&
          candidates.includes(action.championId)
        ) {
          const rest = candidates.filter((id) => id !== action.championId);
          candidates.splice(0, candidates.length, action.championId, ...rest);
        }
        if (candidates.length > 0) {
          await this.executeWithFallback(action.id, 'pick', candidates);
        }
      }
    }

    // Dismiss any active Draft-of-3 modal if our pick action is no longer in progress
    if (this.activeDraftOffer) {
      const stillActive = myActiveActions.some(
        (a) => a.id === this.activeDraftOffer?.actionId
      );
      if (!stillActive) {
        this.emitDraftOffer(null);
      }
    }

    // Auto-open Exodia build(s) in Arena when Auto-Pick or Draft-of-3 + Open Exodia are ON
    // and our champion is actually locked in (completed)
    if (
      this.status.isArena &&
      (this.config.autoPickEnabled || this.config.draftPickEnabled) &&
      this.config.openExodiaOnPick &&
      !this.exodiaOpenedForMatch
    ) {
      const completedPick = flatActions.find(
        (a) =>
          a.actorCellId === localCellId &&
          a.completed &&
          (a.type || '').toLowerCase().includes('pick')
      );

      if (completedPick) {
        if (completedPick.championId === SPECIAL_CHAMPIONS.BRAVERY) {
          if (!this.pendingBraveryExodia) {
            this.pendingBraveryExodia = true;
            this.addLog(
              'info',
              'Bravery locked — will open Exodia build once champion loads'
            );
          }
        } else if (completedPick.championId > 0) {
          const name = this.championNameLookup.get(completedPick.championId);
          const key = this.championKeyLookup.get(completedPick.championId);
          await this.triggerExodiaLookup(
            [name, key].filter((v): v is string => Boolean(v)),
            this.champLabel(completedPick.championId)
          );
        }
      }
    }
  }

  private async triggerExodiaLookup(identifiers: string[], label: string) {
    this.exodiaOpenedForMatch = true;
    this.pendingBraveryExodia = false;

    const matches = findMainExodiaBuilds(identifiers);
    const metaSrcUrl = buildMetaSrcArenaUrl(label);
    const urls = [...matches.map((m) => m.url), metaSrcUrl];

    await openUrlsInBrowserTabs(urls);

    const msg =
      matches.length > 0
        ? `Opened ${matches.length} Exodia build${
            matches.length === 1 ? '' : 's'
          } + MetaSrc for ${label}`
        : `Opened MetaSrc Arena build for ${label}`;
    this.emitStatus({ lastAction: msg });
    this.addLog('success', msg);
  }

  private async handleInGameBraveryExodia() {
    if (
      !this.pendingBraveryExodia ||
      this.exodiaOpenedForMatch ||
      (!this.config.autoPickEnabled && !this.config.draftPickEnabled) ||
      !this.config.openExodiaOnPick
    ) {
      return;
    }

    const now = Date.now();
    if (now - this.lastLiveApiCheckAt < 2000) return;
    this.lastLiveApiCheckAt = now;

    const liveData = await this.fetchLiveClientData();
    if (!liveData?.activePlayer || !Array.isArray(liveData.allPlayers)) return;

    const activeName = (
      liveData.activePlayer.riotId ||
      liveData.activePlayer.riotIdGameName ||
      liveData.activePlayer.summonerName ||
      ''
    ).toLowerCase();

    const me = liveData.allPlayers.find((p) => {
      const candidates = [p.riotId, p.riotIdGameName, p.summonerName]
        .filter((v): v is string => Boolean(v))
        .map((v) => v.toLowerCase());
      return candidates.includes(activeName);
    });

    if (me?.championName) {
      await this.triggerExodiaLookup([me.championName], me.championName);
    }
  }

  private fetchLiveClientData(): Promise<LiveClientAllGameData | null> {
    return new Promise((resolve) => {
      const req = https.request(
        {
          hostname: '127.0.0.1',
          port: 2999,
          path: '/liveclientdata/allgamedata',
          method: 'GET',
          agent: this.liveAgent,
          timeout: 1500,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            if ((res.statusCode ?? 0) !== 200) {
              resolve(null);
              return;
            }
            try {
              resolve(
                JSON.parse(
                  Buffer.concat(chunks).toString('utf8')
                ) as LiveClientAllGameData
              );
            } catch {
              resolve(null);
            }
          });
        }
      );
      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
      req.end();
    });
  }

  private cryptoShuffle(items: number[]): number[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  private getBanCandidates(
    banList: number[],
    bannedIds: Set<number>,
    teammateProtectedIds: Set<number>
  ): number[] {
    const out: number[] = [];
    for (const champId of banList) {
      if (champId === SPECIAL_CHAMPIONS.NO_BAN) {
        out.push(champId);
        continue;
      }
      if (bannedIds.has(champId) || teammateProtectedIds.has(champId)) continue;
      out.push(champId);
    }

    return out;
  }

  private getPickCandidates(
    pickList: number[],
    bannedIds: Set<number>,
    pickedIds: Set<number>,
    allowBravery: boolean
  ): number[] {
    const out: number[] = [];
    for (const champId of pickList) {
      if (champId === SPECIAL_CHAMPIONS.BRAVERY) {
        if (!allowBravery || this.config.randomizePick) continue;
        out.push(champId);
        continue;
      }
      if (bannedIds.has(champId) || pickedIds.has(champId)) continue;
      if (
        this.pickableIds &&
        this.pickableIds.size > 0 &&
        !this.pickableIds.has(champId)
      ) {
        continue;
      }
      out.push(champId);
    }

    if (this.config.randomizePick) {
      if (out.length > 1) {
        return this.cryptoShuffle(out);
      } else if (out.length === 0 && allowBravery) {
        // Exception fallback: only pick Bravery in Arena if none of the real champions are available
        out.push(SPECIAL_CHAMPIONS.BRAVERY);
      }
    }

    return out;
  }

  private async executeWithFallback(
    actionId: number,
    kind: 'ban' | 'pick',
    candidates: number[]
  ) {
    this.inFlightActionIds.add(actionId);
    try {
      // Minimum 350ms settle time prevents racing Riot's phase transition when delay=0
      const delay = Math.max(350, Math.min(3000, this.config.actionDelayMs));
      await new Promise((r) => setTimeout(r, delay));

      for (const championId of candidates) {
        const ok = await this.lockAction(actionId, championId);
        if (ok) {
          // Short cooldown instead of permanent lock: if server didn't actually mark completed, we retry cleanly
          this.actionCooldownUntil.set(actionId, Date.now() + 1500);
          const verb = kind === 'ban' ? 'Banned' : 'Locked in';
          const msg = `${verb} ${this.champLabel(championId)}`;
          this.emitStatus({ lastAction: msg });
          this.addLog('success', msg);
          return;
        }
      }

      const prev = this.failedActionAttempts.get(actionId) ?? 0;
      this.failedActionAttempts.set(actionId, prev + 1);
      this.actionCooldownUntil.set(actionId, Date.now() + 800);
      this.addLog(
        'error',
        `Could not ${kind} any champion from priority list (attempt ${prev + 1}/8)`
      );
    } finally {
      this.inFlightActionIds.delete(actionId);
    }
  }

  /**
   * Two-step LCU lock-in: hover via PATCH { championId }, then complete via
   * POST .../complete (falling back to PATCH { championId, completed: true }).
   * Works reliably for Arena, Multi-Team Arena 3x6, No Ban (-1), and Bravery (-3).
   */
  private async lockAction(actionId: number, championId: number): Promise<boolean> {
    // 1. Try standard single-shot PATCH { championId, completed: true } first
    const directRes = await this.lcu.request(
      'PATCH',
      `/lol-champ-select/v1/session/actions/${actionId}`,
      { championId, completed: true }
    );
    if (directRes.ok) return true;

    // 2. Fallback: two-step hover + POST /complete (handles Arena special picks like Bravery)
    const hoverRes = await this.lcu.request(
      'PATCH',
      `/lol-champ-select/v1/session/actions/${actionId}`,
      { championId }
    );

    if (!hoverRes.ok) {
      this.addLog(
        'warn',
        `Skipping ${this.champLabel(championId)} (HTTP ${directRes.status}/${hoverRes.status})`
      );
      return false;
    }

    await new Promise((r) => setTimeout(r, 150));

    const completeRes = await this.lcu.request(
      'POST',
      `/lol-champ-select/v1/session/actions/${actionId}/complete`
    );
    if (completeRes.ok) return true;

    this.addLog(
      'warn',
      `Hovered ${this.champLabel(championId)} but lock failed (HTTP ${completeRes.status})`
    );
    return false;
  }
}
