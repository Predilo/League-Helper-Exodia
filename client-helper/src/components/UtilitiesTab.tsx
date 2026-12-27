import React, { useCallback, useEffect, useState } from 'react';
import {
  CornerDownRight,
  LogOut,
  PackageOpen,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  CapsuleSummary,
  ChampionShardSummary,
  DisenchantResult,
  LobbyMode,
  OpenCapsulesResult,
} from '../types';
import { playSound } from '../sound';

type DisenchantMode = 'duplicates' | 'all' | 'owned-cosmetics' | 'eternals';

interface UtilitiesTabProps {
  connected: boolean;
}

export const UtilitiesTab: React.FC<UtilitiesTabProps> = ({ connected }) => {
  const [summary, setSummary] = useState<ChampionShardSummary | null>(null);
  const [capsules, setCapsules] = useState<CapsuleSummary | null>(null);
  const [loadingLoot, setLoadingLoot] = useState(false);
  const [runningMode, setRunningMode] = useState<DisenchantMode | null>(null);
  const [openingCapsules, setOpeningCapsules] = useState(false);
  const [restartingUx, setRestartingUx] = useState(false);
  const [lobbyAction, setLobbyAction] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const refreshLoot = useCallback(async () => {
    const api = window.arenaHelper;
    if (!api || !connected) {
      setSummary(null);
      setCapsules(null);
      return;
    }
    setLoadingLoot(true);
    try {
      const [shardData, capsuleData] = await Promise.all([
        api.getShardSummary(),
        api.getCapsuleSummary(),
      ]);
      setSummary(shardData);
      setCapsules(capsuleData);
    } finally {
      setLoadingLoot(false);
    }
  }, [connected]);

  useEffect(() => {
    void refreshLoot();
  }, [refreshLoot]);

  useEffect(() => {
    if (!connected) {
      setConfirmAll(false);
    }
  }, [connected]);

  // Auto-dismiss feedback toast after 3.5s
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, [feedback]);

  const handleDisenchant = async (mode: DisenchantMode) => {
    const api = window.arenaHelper;
    if (!api || !connected || runningMode || openingCapsules) return;

    setConfirmAll(false);
    setFeedback(null);
    setRunningMode(mode);

    try {
      const res: DisenchantResult = await api.disenchantShards(mode);
      if (res.ok) {
        if (res.disenchantedCount === 0) {
          setFeedback({
            tone: 'success',
            text:
              mode === 'duplicates'
                ? 'No duplicate champion shards to disenchant.'
                : mode === 'all'
                  ? 'No champion shards found in your loot.'
                  : mode === 'owned-cosmetics'
                    ? 'No already-owned skin or ward shards found.'
                    : 'No Eternals shards found in your loot.',
          });
        } else {
          playSound('loot');
          setFeedback({
            tone: 'success',
            text: `Disenchanted ${res.disenchantedCount} shard${
              res.disenchantedCount === 1 ? '' : 's'
            } for +${res.essenceGained.toLocaleString()} ${res.essenceType}.`,
          });
        }
        await refreshLoot();
      } else {
        playSound('error');
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Disenchant failed.',
        });
      }
    } finally {
      setRunningMode(null);
    }
  };

  const handleOpenCapsules = async () => {
    const api = window.arenaHelper;
    if (!api || !connected || openingCapsules || runningMode) return;

    setFeedback(null);
    setOpeningCapsules(true);

    try {
      const res: OpenCapsulesResult = await api.openAllCapsules();
      if (res.ok) {
        if (res.openedCount > 0) {
          playSound('loot');
        }
        setFeedback({
          tone: 'success',
          text:
            res.openedCount === 0
              ? 'No openable capsules or orbs found.'
              : `Opened ${res.openedCount} capsule${
                  res.openedCount === 1 ? '' : 's'
                } & orb${res.openedCount === 1 ? '' : 's'}.`,
        });
        await refreshLoot();
      } else {
        playSound('error');
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Could not open capsules.',
        });
      }
    } finally {
      setOpeningCapsules(false);
    }
  };

  const handleCreateLobby = async (mode: LobbyMode) => {
    const api = window.arenaHelper;
    if (!api || !connected || lobbyAction) return;
    setFeedback(null);
    setLobbyAction(mode);
    try {
      const res = await api.createLobby(mode);
      if (res.ok) {
        const label =
          mode === 'arena'
            ? 'Arena'
            : mode === 'aram-mayhem'
              ? 'ARAM Mayhem'
              : mode === 'aram'
                ? 'ARAM'
                : 'Ranked Solo/Duo';
        setFeedback({ tone: 'success', text: `Created ${label} lobby.` });
      } else {
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Could not create lobby.',
        });
      }
    } finally {
      setLobbyAction(null);
    }
  };

  const handleLeaveLobby = async () => {
    const api = window.arenaHelper;
    if (!api || !connected || lobbyAction) return;
    setFeedback(null);
    setLobbyAction('leave');
    try {
      const res = await api.leaveLobby();
      if (res.ok) {
        setFeedback({ tone: 'success', text: 'Left lobby cleanly.' });
      } else {
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Could not leave lobby.',
        });
      }
    } finally {
      setLobbyAction(null);
    }
  };

  const handleRestartUx = async () => {
    const api = window.arenaHelper;
    if (!api || !connected || restartingUx) return;
    setFeedback(null);
    setRestartingUx(true);
    try {
      const res = await api.restartUx();
      if (res.ok) {
        setFeedback({
          tone: 'success',
          text: 'League Client UX restarted. Your lobby and queue stay intact.',
        });
      } else {
        setFeedback({
          tone: 'error',
          text: res.error ?? 'Could not restart League Client UX.',
        });
      }
    } finally {
      setRestartingUx(false);
    }
  };

  const lootBusy = runningMode !== null || openingCapsules;
  const canDisenchantDuplicates =
    connected && !lootBusy && (summary ? summary.duplicateShards > 0 : false);
  const canDisenchantAll =
    connected && !lootBusy && (summary ? summary.totalShards > 0 : false);
  const canDisenchantOwnedCosmetics =
    connected &&
    !lootBusy &&
    (summary ? summary.ownedCosmeticShards > 0 : false);
  const canDisenchantEternals =
    connected && !lootBusy && (summary ? summary.eternalsShards > 0 : false);
  const canOpenCapsules =
    connected && !lootBusy && (capsules ? capsules.totalCapsules > 0 : false);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto arena-scroll max-w-[760px] w-full mx-auto px-2">
      <div className="divide-y divide-[#24262b]">
        {/* Group 1: Disenchant Tree */}
        <div className="py-3.5">
          {/* Tree Parent Header */}
          <div className="flex items-center justify-between gap-4 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[15px] font-semibold text-[#f0e6d2] truncate">
                Disenchant
              </h2>
              <button
                type="button"
                disabled={!connected || loadingLoot || lootBusy}
                onClick={() => void refreshLoot()}
                aria-label="Refresh loot"
                title="Refresh loot inventory"
                className="p-1 rounded text-[#8f949e] hover:text-[#f0e6d2] hover:bg-[#25272c] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingLoot ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
            {!connected && (
              <span className="text-xs text-[#8f949e]">
                Open League to scan loot
              </span>
            )}
          </div>

          {/* Child 1: Champion Shards */}
          <div className="flex items-center justify-between gap-4 pl-5 py-2">
            <div className="min-w-0 flex-1 flex items-start gap-2.5">
              <CornerDownRight className="w-3.5 h-3.5 mt-1 shrink-0 text-[#636770]" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#f0e6d2] truncate">
                  Champion Shards
                </div>
                <p className="text-xs text-[#8f949e] mt-0.5 tabular-nums truncate">
                  {!connected
                    ? 'Disenchant duplicate or all champion shards into Blue Essence.'
                    : summary
                      ? `${summary.duplicateShards} dupes (+${summary.duplicateBlueEssence.toLocaleString()} BE) · ${summary.totalShards} total (+${summary.totalBlueEssence.toLocaleString()} BE)`
                      : 'Scanning...'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {confirmAll ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmAll(false)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#30333b] text-[#c4c7cf] hover:text-[#f0e6d2] hover:bg-[#25272c] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!canDisenchantAll}
                    onClick={() => void handleDisenchant('all')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#e04f5f] hover:bg-[#ea6372] text-[#121315] transition-colors cursor-pointer"
                  >
                    Confirm All
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!canDisenchantDuplicates}
                    onClick={() => void handleDisenchant('duplicates')}
                    title="Keep 1 copy of each shard and disenchant extras"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    {runningMode === 'duplicates' ? 'Working...' : 'Duplicates'}
                  </button>
                  <button
                    type="button"
                    disabled={!canDisenchantAll}
                    onClick={() => setConfirmAll(true)}
                    title="Disenchant all champion shards into Blue Essence"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#e04f5f]/50 bg-[#2c1a20] hover:bg-[#3a2029] text-[#f28b97] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    {runningMode === 'all' ? 'Working...' : 'Everything'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Child 2: Already-Owned Skin & Ward Shards */}
          <div className="flex items-center justify-between gap-4 pl-5 py-2">
            <div className="min-w-0 flex-1 flex items-start gap-2.5">
              <CornerDownRight className="w-3.5 h-3.5 mt-1 shrink-0 text-[#636770]" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#f0e6d2] truncate">
                  Already-Owned Skins &amp; Wards
                </div>
                <p className="text-xs text-[#8f949e] mt-0.5 tabular-nums truncate">
                  {!connected
                    ? 'Only disenchants skin & ward shards you already own into Orange Essence.'
                    : summary
                      ? summary.ownedCosmeticShards > 0
                        ? `${summary.ownedCosmeticShards} owned duplicate${
                            summary.ownedCosmeticShards === 1 ? '' : 's'
                          } (+${summary.ownedCosmeticOrangeEssence.toLocaleString()} OE)`
                        : 'No already-owned skin or ward shards.'
                      : 'Scanning...'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!canDisenchantOwnedCosmetics}
              onClick={() => void handleDisenchant('owned-cosmetics')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
            >
              {runningMode === 'owned-cosmetics' ? 'Working...' : 'Disenchant'}
            </button>
          </div>

          {/* Child 3: Eternals Shards */}
          <div className="flex items-center justify-between gap-4 pl-5 py-2">
            <div className="min-w-0 flex-1 flex items-start gap-2.5">
              <CornerDownRight className="w-3.5 h-3.5 mt-1 shrink-0 text-[#636770]" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#f0e6d2] truncate">
                  Eternals Shards
                </div>
                <p className="text-xs text-[#8f949e] mt-0.5 tabular-nums truncate">
                  {!connected
                    ? 'Disenchants all Eternals shards into Orange Essence.'
                    : summary
                      ? summary.eternalsShards > 0
                        ? `${summary.eternalsShards} shard${
                            summary.eternalsShards === 1 ? '' : 's'
                          } (+${summary.eternalsOrangeEssence.toLocaleString()} OE)`
                        : 'No Eternals shards in loot.'
                      : 'Scanning...'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!canDisenchantEternals}
              onClick={() => void handleDisenchant('eternals')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
            >
              {runningMode === 'eternals' ? 'Working...' : 'Disenchant'}
            </button>
          </div>
        </div>

        {/* Row 2: Compact Mass Open Capsules & Orbs */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-[#f0e6d2] truncate">
              Open Capsules &amp; Orbs
            </h2>
            <p className="text-[13px] text-[#8f949e] mt-0.5 tabular-nums truncate">
              {!connected
                ? 'Opens Champion, Honor, and Eternals capsules without animations.'
                : capsules
                  ? capsules.totalCapsules > 0
                    ? `${capsules.totalCapsules} ready to open (${capsules.names
                        .slice(0, 2)
                        .join(', ')}${capsules.names.length > 2 ? ', …' : ''})`
                    : 'No keyless capsules or orbs available.'
                  : 'Scanning capsules...'}
            </p>
          </div>

          <button
            type="button"
            disabled={!canOpenCapsules}
            onClick={() => void handleOpenCapsules()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <PackageOpen className="w-3.5 h-3.5" />
            {openingCapsules ? 'Opening...' : 'Open All'}
          </button>
        </div>

        {/* Row 3: One-Click Lobby Launcher */}
        <div className="flex items-center justify-between gap-4 py-3.5 flex-wrap">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-[#f0e6d2] truncate">
              Quick Launch
            </h2>
            <p className="text-[13px] text-[#8f949e] mt-0.5 truncate">
              Create an Arena, ARAM Mayhem, ARAM, or Ranked Solo/Duo lobby in one click.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              disabled={!connected || lobbyAction !== null}
              onClick={() => void handleCreateLobby('arena')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
            >
              Arena
            </button>
            <button
              type="button"
              disabled={!connected || lobbyAction !== null}
              onClick={() => void handleCreateLobby('aram-mayhem')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#373a42] bg-[#1c1d21] hover:bg-[#27292f] hover:border-[#c89b3c] text-[#f0e6d2] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
            >
              ARAM Mayhem
            </button>
            <button
              type="button"
              disabled={!connected || lobbyAction !== null}
              onClick={() => void handleCreateLobby('aram')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#373a42] bg-[#1c1d21] hover:bg-[#27292f] hover:border-[#c89b3c] text-[#f0e6d2] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
            >
              ARAM
            </button>
            <button
              type="button"
              disabled={!connected || lobbyAction !== null}
              onClick={() => void handleCreateLobby('ranked')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#373a42] bg-[#1c1d21] hover:bg-[#27292f] hover:border-[#c89b3c] text-[#f0e6d2] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none transition-colors cursor-pointer"
            >
              Ranked Solo/Duo
            </button>
          </div>
        </div>

        {/* Row 4: Force Leave Stuck Lobby */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-[#f0e6d2] truncate">
              Force Leave Lobby
            </h2>
            <p className="text-[13px] text-[#8f949e] mt-0.5 truncate">
              Exits a frozen or bugged lobby when the client leave button is stuck.
            </p>
          </div>

          <button
            type="button"
            disabled={!connected || lobbyAction !== null}
            onClick={() => void handleLeaveLobby()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#373a42] bg-[#1c1d21] hover:bg-[#27292f] hover:border-[#e04f5f]/60 text-[#f0e6d2] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            {lobbyAction === 'leave' ? 'Leaving...' : 'Leave Lobby'}
          </button>
        </div>

        {/* Row 5: Compact Quick Client Restart */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-[#f0e6d2] truncate">
              Quick Client Restart
            </h2>
            <p className="text-[13px] text-[#8f949e] mt-0.5 truncate">
              Reloads the League UI when frozen or stuck without leaving your lobby.
            </p>
          </div>

          <button
            type="button"
            disabled={!connected || restartingUx}
            onClick={() => void handleRestartUx()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#373a42] bg-[#1c1d21] hover:bg-[#27292f] hover:border-[#c89b3c] text-[#f0e6d2] disabled:border-[#282a30] disabled:bg-[#23252a] disabled:text-[#6d717a] disabled:pointer-events-none flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw
              className={`w-3.5 h-3.5 ${restartingUx ? 'animate-spin' : ''}`}
            />
            {restartingUx ? 'Restarting...' : 'Restart UX'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-3 px-3.5 py-2 rounded-lg text-xs border ${
            feedback.tone === 'success'
              ? 'bg-[#0c2427] border-[#0ac8b9]/35 text-[#5ce8dc]'
              : 'bg-[#2a1720] border-[#e04f5f]/40 text-[#f5b4bc]'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
};
