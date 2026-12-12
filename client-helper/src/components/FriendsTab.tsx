import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { FriendEntry, FriendStatusTier, HelperConfig } from '../types';
import { ToggleSwitch } from './ToggleSwitch';

type FriendsSubTab = 'list' | 'automation';

interface FriendsTabProps {
  connected: boolean;
  config: HelperConfig;
  onPatchConfig: (patch: Partial<HelperConfig>) => void;
}

const STATUS_RANK: Record<FriendStatusTier, number> = {
  online: 0,
  away: 1,
  offline: 2,
};

function compareFriends(a: FriendEntry, b: FriendEntry): number {
  const tierDiff = STATUS_RANK[a.statusTier] - STATUS_RANK[b.statusTier];
  if (tierDiff !== 0) return tierDiff;
  return a.displayName.localeCompare(b.displayName, undefined, {
    sensitivity: 'base',
  });
}

function statusDotColor(tier: FriendStatusTier, availability: string): string {
  if (tier === 'online') {
    return availability.toLowerCase() === 'dnd' ? '#58a6ff' : '#0ac8b9';
  }
  if (tier === 'away') return '#e5be67';
  return '#555861';
}

function statusLabel(tier: FriendStatusTier, availability: string): string {
  const a = availability.toLowerCase();
  if (a === 'dnd') return 'In Game';
  if (tier === 'online') return 'Online';
  if (a === 'mobile') return 'Mobile';
  if (tier === 'away') return 'Away';
  return 'Offline';
}

function formatSyncedTime(iso: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export const FriendsTab: React.FC<FriendsTabProps> = ({
  connected,
  config,
  onPatchConfig,
}) => {
  const [subTab, setSubTab] = useState<FriendsSubTab>('list');
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [isCached, setIsCached] = useState(false);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [cachedAccount, setCachedAccount] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [removingTarget, setRemovingTarget] = useState<FriendEntry | null>(
    null
  );
  const [countdown, setCountdown] = useState(5);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const refreshFriends = useCallback(async () => {
    const api = window.arenaHelper;
    if (!api) {
      setFriends([]);
      setIsCached(false);
      setSyncedAt(null);
      setCachedAccount(null);
      return;
    }
    setLoading(true);
    try {
      const snapshot = await api.getFriends();
      setFriends(snapshot.friends);
      setIsCached(snapshot.cached);
      setSyncedAt(snapshot.syncedAt);
      setCachedAccount(snapshot.accountName);
    } finally {
      setLoading(false);
    }
  }, [connected]);

  useEffect(() => {
    void refreshFriends();
  }, [refreshFriends]);

  // Cancel any pending friend removal if League disconnects
  useEffect(() => {
    if (!connected) {
      setRemovingTarget(null);
    }
  }, [connected]);

  // Auto-dismiss feedback toast after 3.5s
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, [feedback]);

  // Clear transient feedback & pending removal when switching subtabs
  useEffect(() => {
    setFeedback(null);
    setRemovingTarget(null);
  }, [subTab]);

  // 5-second danger countdown timer for friend removal
  useEffect(() => {
    if (!removingTarget) return;
    setCountdown(5);
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [removingTarget]);

  const starredSet = useMemo(
    () => new Set(config.starredFriends),
    [config.starredFriends]
  );

  const toggleStar = (key: string) => {
    const isStarred = starredSet.has(key);
    const nextStarred = isStarred
      ? config.starredFriends.filter((k) => k !== key)
      : [...config.starredFriends, key];

    // If unstarring, also prune from invite automation lists
    if (isStarred) {
      onPatchConfig({
        starredFriends: nextStarred,
        autoAcceptInviteFriends: config.autoAcceptInviteFriends.filter(
          (k) => k !== key
        ),
        autoInviteFriends: config.autoInviteFriends.filter((k) => k !== key),
      });
    } else {
      onPatchConfig({ starredFriends: nextStarred });
    }
  };

  const toggleListMembership = (
    field: 'autoAcceptInviteFriends' | 'autoInviteFriends',
    key: string
  ) => {
    const current = config[field];
    const next = current.includes(key)
      ? current.filter((k) => k !== key)
      : [...current, key];
    onPatchConfig({ [field]: next });
  };

  const confirmRemoveFriend = async () => {
    const api = window.arenaHelper;
    if (!api || !removingTarget || countdown > 0 || deleting) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const target = removingTarget;
      const res = await api.removeFriend(target.chatId, target.riotId);
      if (res.ok) {
        setFriends((prev) => prev.filter((f) => f.key !== target.key));
        if (starredSet.has(target.key)) {
          toggleStar(target.key);
        }
        setFeedback({
          tone: 'success',
          text: `Removed ${target.riotId} from your friend list.`,
        });
      } else {
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Could not remove friend.',
        });
      }
      setRemovingTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        f.riotId.toLowerCase().includes(q) ||
        f.groupName.toLowerCase().includes(q)
    );
  }, [friends, query]);

  const starredList = useMemo(
    () =>
      filteredFriends.filter((f) => starredSet.has(f.key)).sort(compareFriends),
    [filteredFriends, starredSet]
  );

  const groupedUnstarred = useMemo(() => {
    const groups = new Map<string, FriendEntry[]>();
    for (const f of filteredFriends) {
      if (starredSet.has(f.key)) continue;
      const g = f.groupName || 'General';
      const arr = groups.get(g) ?? [];
      arr.push(f);
      groups.set(g, arr);
    }

    return Array.from(groups.entries())
      .map(([name, members]) => ({
        name,
        members: members.sort(compareFriends),
      }))
      .sort((a, b) => {
        if (a.name.toLowerCase() === 'general') return -1;
        if (b.name.toLowerCase() === 'general') return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
  }, [filteredFriends, starredSet]);

  const allStarredFriends = useMemo(
    () => friends.filter((f) => starredSet.has(f.key)).sort(compareFriends),
    [friends, starredSet]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col max-w-[760px] w-full mx-auto px-2 overflow-hidden">
      {/* Subtab Bar + Refresh */}
      <div className="flex items-center justify-between gap-3 pb-3.5 shrink-0">
        <div
          role="tablist"
          aria-label="Friends sections"
          className="inline-flex items-center gap-1 bg-[#1c1d21] p-1 rounded-lg border border-[#2a2c33]"
        >
          <button
            role="tab"
            type="button"
            aria-selected={subTab === 'list'}
            onClick={() => setSubTab('list')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'list'
                ? 'bg-[#c89b3c] text-[#121315]'
                : 'text-[#8f949e] hover:text-[#f0e6d2]'
            }`}
          >
            List
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={subTab === 'automation'}
            onClick={() => setSubTab('automation')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'automation'
                ? 'bg-[#c89b3c] text-[#121315]'
                : 'text-[#8f949e] hover:text-[#f0e6d2]'
            }`}
          >
            Automation
          </button>
        </div>

        <button
          type="button"
          disabled={!connected || loading}
          onClick={() => void refreshFriends()}
          className="px-2.5 py-1.5 rounded-lg border border-[#2e3037] bg-[#1c1d21] hover:border-[#3f424b] text-xs font-medium text-[#c4c7cf] hover:text-[#f0e6d2] disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-3 px-3.5 py-2 rounded-lg text-xs border shrink-0 ${
            feedback.tone === 'success'
              ? 'bg-[#0c2427] border-[#0ac8b9]/35 text-[#5ce8dc]'
              : 'bg-[#2c1a20] border-[#e04f5f]/40 text-[#f5b4bc]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Danger Countdown Banner for Removing a Friend */}
      {removingTarget && (
        <div className="mb-3 px-4 py-3 rounded-lg border border-[#e04f5f]/50 bg-[#2a171d] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#e04f5f] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#f0e6d2] truncate">
                Remove {removingTarget.riotId}?
              </div>
              <p className="text-xs text-[#e3b5bc] mt-0.5">
                This permanently removes them from your League friend list.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setRemovingTarget(null)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#4a2b34] text-[#e6d5d8] hover:bg-[#381f27] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={countdown > 0 || deleting}
              onClick={() => void confirmRemoveFriend()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums bg-[#e04f5f] hover:bg-[#ea6372] text-[#121315] disabled:bg-[#3a232a] disabled:text-[#a67b84] disabled:pointer-events-none transition-colors cursor-pointer min-w-[116px]"
            >
              {deleting
                ? 'Removing...'
                : countdown > 0
                  ? `Confirm (${countdown}s)`
                  : 'Confirm Remove'}
            </button>
          </div>
        </div>
      )}

      {/* Offline Cache Notice */}
      {isCached && friends.length > 0 && (
        <div className="mb-3 px-3.5 py-2 rounded-lg text-xs border border-[#2e3037] bg-[#191a1f] text-[#a7acb7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
            <span className="truncate">
              Offline cache
              {cachedAccount ? ` (${cachedAccount})` : ''}
              {syncedAt ? ` · synced ${formatSyncedTime(syncedAt)}` : ''}
            </span>
          </div>
          <span className="text-[#7d828d] shrink-0">
            Stars &amp; automations work offline
          </span>
        </div>
      )}

      {subTab === 'list' ? (
        !connected && friends.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 rounded-xl border border-dashed border-[#282a30]">
            <p className="text-sm font-medium text-[#c4c7cf]">
              No cached friends yet
            </p>
            <p className="text-xs text-[#8f949e] mt-1 max-w-[300px]">
              Open League of Legends once to sync your friend list. After that,
              you can star friends and configure automations even when League is
              closed.
            </p>
          </div>
        ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Search Input */}
          <div className="relative mb-3 shrink-0">
            <Search className="w-4 h-4 text-[#8f949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search friends or groups..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#1c1d21] border border-[#2e3037] text-[#f0e6d2] placeholder:text-[#8f949e] focus:outline-none focus:border-[#c89b3c] transition-colors"
            />
          </div>

          {/* Grouped Friends List */}
          <div className="flex-1 min-h-0 overflow-y-auto arena-scroll pr-1 space-y-4">
            {starredList.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5be67] mb-1.5 px-1">
                  <Star className="w-3.5 h-3.5 fill-[#c89b3c] text-[#c89b3c]" />
                  <span>Starred ({starredList.length})</span>
                </div>
                <div className="divide-y divide-[#202227] rounded-lg border border-[#2a2c33] bg-[#17181c]">
                  {starredList.map((f) => (
                    <FriendRow
                      key={f.key}
                      friend={f}
                      starred
                      offline={isCached}
                      canRemove={connected}
                      onToggleStar={() => toggleStar(f.key)}
                      onRequestRemove={() => setRemovingTarget(f)}
                    />
                  ))}
                </div>
              </div>
            )}

            {groupedUnstarred.map((group) => (
              <div key={group.name}>
                <div className="text-xs font-semibold text-[#8f949e] mb-1.5 px-1">
                  {group.name} ({group.members.length})
                </div>
                <div className="divide-y divide-[#202227] rounded-lg border border-[#24262b] bg-[#16171a]">
                  {group.members.map((f) => (
                    <FriendRow
                      key={f.key}
                      friend={f}
                      starred={false}
                      offline={isCached}
                      canRemove={connected}
                      onToggleStar={() => toggleStar(f.key)}
                      onRequestRemove={() => setRemovingTarget(f)}
                    />
                  ))}
                </div>
              </div>
            ))}

            {starredList.length === 0 && groupedUnstarred.length === 0 && (
              <div className="py-12 text-center text-xs text-[#8f949e]">
                {loading ? 'Loading friends...' : 'No friends match your search.'}
              </div>
            )}
          </div>
        </div>
        )
      ) : (
        /* Subtab 2: Automation */
        <div className="flex-1 min-h-0 overflow-y-auto arena-scroll pr-1 divide-y divide-[#24262b]">
          {/* Automation 1: Auto-Accept Invites From */}
          <div className="pb-4">
            <ToggleSwitch
              checked={config.autoAcceptInvitesEnabled}
              onChange={(autoAcceptInvitesEnabled) =>
                onPatchConfig({ autoAcceptInvitesEnabled })
              }
              label="Auto-Accept Invites"
              description="Automatically accepts lobby invitations from selected starred friends."
              accent="teal"
            />

            <StarredFriendPicker
              friends={allStarredFriends}
              selectedKeys={config.autoAcceptInviteFriends}
              disabled={!config.autoAcceptInvitesEnabled}
              offline={isCached}
              onToggle={(key) =>
                toggleListMembership('autoAcceptInviteFriends', key)
              }
              onGoToList={() => setSubTab('list')}
            />
          </div>

          {/* Automation 2: Auto-Invite (Online Only) */}
          <div className="pt-1 pb-4">
            <ToggleSwitch
              checked={config.autoInviteEnabled}
              onChange={(autoInviteEnabled) =>
                onPatchConfig({ autoInviteEnabled })
              }
              label="Auto-Invite"
              description="Automatically invites selected starred friends when you enter a lobby (only if they are Online)."
              accent="gold"
            />

            <StarredFriendPicker
              friends={allStarredFriends}
              selectedKeys={config.autoInviteFriends}
              disabled={!config.autoInviteEnabled}
              offline={isCached}
              onToggle={(key) => toggleListMembership('autoInviteFriends', key)}
              onGoToList={() => setSubTab('list')}
            />
          </div>
        </div>
      )}
    </div>
  );
};

const FriendRow: React.FC<{
  friend: FriendEntry;
  starred: boolean;
  offline: boolean;
  canRemove: boolean;
  onToggleStar: () => void;
  onRequestRemove: () => void;
}> = ({ friend, starred, offline, canRemove, onToggleStar, onRequestRemove }) => {
  return (
    <div className="group flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#1e2026] transition-colors">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{
            backgroundColor: offline
              ? '#555861'
              : statusDotColor(friend.statusTier, friend.availability),
          }}
        />
        <span className="text-sm font-medium text-[#f0e6d2] truncate">
          {friend.riotId}
        </span>
        {!offline && (
          <span className="text-xs text-[#7d828d] shrink-0">
            {statusLabel(friend.statusTier, friend.availability)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleStar}
          aria-label={starred ? `Unstar ${friend.riotId}` : `Star ${friend.riotId}`}
          title={starred ? 'Remove from Starred' : 'Star friend'}
          className={`p-1.5 rounded-md transition-colors cursor-pointer ${
            starred
              ? 'text-[#c89b3c] hover:bg-[#2a2417]'
              : 'text-[#636770] hover:text-[#c89b3c] hover:bg-[#25272c]'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${starred ? 'fill-[#c89b3c]' : ''}`} />
        </button>

        {canRemove && (
          <button
            type="button"
            onClick={onRequestRemove}
            aria-label={`Remove ${friend.riotId}`}
            title="Remove friend"
            className="p-1.5 rounded-md text-[#636770] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#e04f5f] hover:bg-[#361d25] transition-all cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

const StarredFriendPicker: React.FC<{
  friends: FriendEntry[];
  selectedKeys: string[];
  disabled: boolean;
  offline: boolean;
  onToggle: (key: string) => void;
  onGoToList: () => void;
}> = ({ friends, selectedKeys, disabled, offline, onToggle, onGoToList }) => {
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  if (friends.length === 0) {
    return (
      <div className="pl-1 text-xs text-[#8f949e]">
        No starred friends yet.{' '}
        <button
          type="button"
          onClick={onGoToList}
          className="text-[#e5be67] hover:underline underline-offset-4 cursor-pointer"
        >
          Star friends in List
        </button>{' '}
        to select them here.
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap gap-2 pt-1 transition-opacity ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      }`}
    >
      {friends.map((f) => {
        const active = selectedSet.has(f.key);
        return (
          <button
            key={f.key}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(f.key)}
            className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              active
                ? 'border-[#c89b3c]/70 bg-[#2a2417] text-[#f0e6d2]'
                : 'border-[#2e3037] bg-[#1c1d21] text-[#8f949e] hover:text-[#f0e6d2] hover:border-[#3e414a]'
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{
                backgroundColor: offline
                  ? '#555861'
                  : statusDotColor(f.statusTier, f.availability),
              }}
            />
            <span>{f.displayName}</span>
            {active && <Check className="w-3 h-3 text-[#c89b3c]" />}
          </button>
        );
      })}
    </div>
  );
};
