import fs from 'node:fs';
import path from 'node:path';
import {
  createEmptyRankedRolePriorities,
  DEFAULT_CONFIG,
  FriendEntry,
  FriendsListSnapshot,
  HelperConfig,
  PriorityMode,
  PriorityPreset,
  RANKED_ROLES,
  RankedPositionPreference,
  RankedRole,
  RankedRolePriorities,
} from './types';

const VALID_PRIORITY_MODES = new Set<PriorityMode>([
  'arena',
  'aram-mayhem',
  'aram',
  'ranked',
]);

const VALID_RANKED_ROLES = new Set<RankedRole>(RANKED_ROLES);

const VALID_POSITION_PREFS = new Set<RankedPositionPreference>([
  'TOP',
  'JUNGLE',
  'MIDDLE',
  'BOTTOM',
  'UTILITY',
  'FILL',
]);

function parseNumberArray(value: unknown, fallback: number[]): number[] {
  return Array.isArray(value)
    ? value.filter((n): n is number => typeof n === 'number')
    : fallback;
}

function parseRankedRolePriorities(value: unknown): RankedRolePriorities {
  const base = createEmptyRankedRolePriorities();
  if (!value || typeof value !== 'object') return base;
  const record = value as Record<string, unknown>;
  for (const role of RANKED_ROLES) {
    const entry = record[role];
    if (entry && typeof entry === 'object') {
      const obj = entry as { banPriority?: unknown; pickPriority?: unknown };
      base[role] = {
        banPriority: parseNumberArray(obj.banPriority, []),
        pickPriority: parseNumberArray(obj.pickPriority, []),
      };
    }
  }
  return base;
}

function parsePriorityPresets(value: unknown): PriorityPreset[] {
  if (!Array.isArray(value)) return [];
  const out: PriorityPreset[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<PriorityPreset>;
    if (
      typeof obj.id !== 'string' ||
      !obj.id ||
      typeof obj.name !== 'string' ||
      !obj.name.trim() ||
      typeof obj.mode !== 'string' ||
      !VALID_PRIORITY_MODES.has(obj.mode as PriorityMode)
    ) {
      continue;
    }
    const role =
      obj.mode === 'ranked' &&
      typeof obj.role === 'string' &&
      VALID_RANKED_ROLES.has(obj.role as RankedRole)
        ? (obj.role as RankedRole)
        : undefined;
    if (obj.mode === 'ranked' && !role) continue;
    out.push({
      id: obj.id,
      name: obj.name.trim(),
      mode: obj.mode as PriorityMode,
      ...(role ? { role } : {}),
      banPriority: parseNumberArray(obj.banPriority, []),
      pickPriority: parseNumberArray(obj.pickPriority, []),
      createdAt:
        typeof obj.createdAt === 'string'
          ? obj.createdAt
          : new Date().toISOString(),
    });
  }
  return out;
}

export class ConfigStore {
  private filePath: string;
  private config: HelperConfig;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'arena-helper-config.json');
    this.config = this.load();
  }

  private load(): HelperConfig {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<HelperConfig>;
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          banPriority: parseNumberArray(
            parsed.banPriority,
            DEFAULT_CONFIG.banPriority
          ),
          pickPriority: parseNumberArray(
            parsed.pickPriority,
            DEFAULT_CONFIG.pickPriority
          ),
          draftPickEnabled: (() => {
            const picks = parseNumberArray(
              parsed.pickPriority,
              DEFAULT_CONFIG.pickPriority
            );
            const hasEnough = picks.filter((id) => id > 0).length >= 10;
            return Boolean(parsed.draftPickEnabled) && hasEnough && !parsed.autoPickEnabled;
          })(),
          aramMayhemPickPriority: parseNumberArray(
            parsed.aramMayhemPickPriority,
            DEFAULT_CONFIG.aramMayhemPickPriority
          ),
          aramPickPriority: parseNumberArray(
            parsed.aramPickPriority,
            DEFAULT_CONFIG.aramPickPriority
          ),
          rankedPrimaryRole:
            typeof parsed.rankedPrimaryRole === 'string' &&
            VALID_POSITION_PREFS.has(
              parsed.rankedPrimaryRole as RankedPositionPreference
            )
              ? (parsed.rankedPrimaryRole as RankedPositionPreference)
              : DEFAULT_CONFIG.rankedPrimaryRole,
          rankedSecondaryRole:
            typeof parsed.rankedSecondaryRole === 'string' &&
            VALID_POSITION_PREFS.has(
              parsed.rankedSecondaryRole as RankedPositionPreference
            )
              ? (parsed.rankedSecondaryRole as RankedPositionPreference)
              : DEFAULT_CONFIG.rankedSecondaryRole,
          soundEnabled:
            typeof parsed.soundEnabled === 'boolean'
              ? parsed.soundEnabled
              : DEFAULT_CONFIG.soundEnabled,
          rankedRolePriorities: parseRankedRolePriorities(
            parsed.rankedRolePriorities
          ),
          priorityPresets: parsePriorityPresets(parsed.priorityPresets),
          squadMembers: Array.isArray(parsed.squadMembers)
            ? parsed.squadMembers.filter((s): s is string => typeof s === 'string')
            : DEFAULT_CONFIG.squadMembers,
          starredFriends: Array.isArray(parsed.starredFriends)
            ? parsed.starredFriends.filter((s): s is string => typeof s === 'string')
            : DEFAULT_CONFIG.starredFriends,
          autoAcceptInviteFriends: Array.isArray(parsed.autoAcceptInviteFriends)
            ? parsed.autoAcceptInviteFriends.filter(
                (s): s is string => typeof s === 'string'
              )
            : DEFAULT_CONFIG.autoAcceptInviteFriends,
          autoInviteFriends: Array.isArray(parsed.autoInviteFriends)
            ? parsed.autoInviteFriends.filter(
                (s): s is string => typeof s === 'string'
              )
            : DEFAULT_CONFIG.autoInviteFriends,
        };
      }
    } catch {
      // Fallback to default
    }
    return { ...DEFAULT_CONFIG };
  }

  get(): HelperConfig {
    return { ...this.config };
  }

  update(patch: Partial<HelperConfig>): HelperConfig {
    const next: HelperConfig = {
      ...this.config,
      ...patch,
    };

    // Enforce mutual exclusion between Auto-Pick and Draft-of-3
    if (patch.draftPickEnabled === true) {
      next.autoPickEnabled = false;
    } else if (patch.autoPickEnabled === true) {
      next.draftPickEnabled = false;
    }

    // Require at least 10 real champions in Arena Pick Priority for Draft-of-3
    const realArenaPickCount = next.pickPriority.filter((id) => id > 0).length;
    if (realArenaPickCount < 10) {
      next.draftPickEnabled = false;
    }

    this.config = next;
    this.save();
    return this.get();
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }
}

interface PersistedFriendsCache {
  friends: FriendEntry[];
  syncedAt: string | null;
  accountName: string | null;
}

export class FriendsCacheStore {
  private filePath: string;
  private cache: PersistedFriendsCache;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'friends-cache.json');
    this.cache = this.load();
  }

  private load(): PersistedFriendsCache {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedFriendsCache>;
        const friends = Array.isArray(parsed.friends)
          ? parsed.friends
              .filter(
                (f): f is FriendEntry =>
                  Boolean(f) &&
                  typeof f.key === 'string' &&
                  typeof f.displayName === 'string' &&
                  typeof f.riotId === 'string'
              )
              .map((f) => ({
                key: f.key,
                chatId: typeof f.chatId === 'string' ? f.chatId : '',
                summonerId: typeof f.summonerId === 'number' ? f.summonerId : 0,
                displayName: f.displayName,
                riotId: f.riotId,
                groupName:
                  typeof f.groupName === 'string' && f.groupName
                    ? f.groupName
                    : 'General',
                availability: 'offline',
                statusTier: 'offline' as const,
              }))
          : [];
        return {
          friends,
          syncedAt: typeof parsed.syncedAt === 'string' ? parsed.syncedAt : null,
          accountName:
            typeof parsed.accountName === 'string' ? parsed.accountName : null,
        };
      }
    } catch {
      // Fallback to empty cache
    }
    return { friends: [], syncedAt: null, accountName: null };
  }

  getSnapshot(): FriendsListSnapshot {
    return {
      friends: this.cache.friends.map((f) => ({ ...f })),
      cached: true,
      syncedAt: this.cache.syncedAt,
      accountName: this.cache.accountName,
    };
  }

  saveFriends(friends: FriendEntry[], accountName: string | null): string {
    const syncedAt = new Date().toISOString();
    this.cache = {
      friends: friends.map((f) => ({
        ...f,
        availability: 'offline',
        statusTier: 'offline',
      })),
      syncedAt,
      accountName,
    };
    this.persist();
    return syncedAt;
  }

  removeByChatId(chatId: string) {
    if (!chatId) return;
    const next = this.cache.friends.filter((f) => f.chatId !== chatId);
    if (next.length !== this.cache.friends.length) {
      this.cache = { ...this.cache, friends: next };
      this.persist();
    }
  }

  private persist() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.cache, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }
}
