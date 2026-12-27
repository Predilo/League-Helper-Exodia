import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Minus,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { fetchChampions } from './ddragon';
import {
  ActivityLogEntry,
  ArenaDraftOffer,
  BRAVERY_ENTRY,
  ChampionEntry,
  ClientStatus,
  createEmptyRankedRolePriorities,
  HelperConfig,
  NO_BAN_ENTRY,
  PriorityMode,
  PriorityPreset,
  RANKED_ROLES,
  RankedPositionPreference,
  RankedRole,
  SPECIAL_CHAMPIONS,
  UpdateInfo,
} from './types';
import { ToggleSwitch } from './components/ToggleSwitch';
import { PriorityColumn } from './components/PriorityColumn';
import { PresetsBar } from './components/PresetsBar';
import { UtilitiesTab } from './components/UtilitiesTab';
import { FriendsSubTab, FriendsTab } from './components/FriendsTab';
import { ArenaDraftModal } from './components/ArenaDraftModal';
import { playSound, setSoundEnabled } from './sound';

type ActiveTab = 'toggles' | 'priority' | 'friends' | 'utilities';

const FALLBACK_CONFIG: HelperConfig = {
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

const FALLBACK_STATUS: ClientStatus = {
  connected: false,
  summonerName: null,
  phase: 'Disconnected',
  isArena: false,
  activeMode: null,
  queueId: null,
  mapId: null,
  lastAction: null,
};

const PRIORITY_MODE_TABS: Array<{ id: PriorityMode; label: string }> = [
  { id: 'arena', label: 'Arena' },
  { id: 'aram-mayhem', label: 'ARAM Mayhem' },
  { id: 'aram', label: 'ARAM' },
  { id: 'ranked', label: 'Ranked Solo/Duo' },
];

const ROLE_LABELS: Record<RankedPositionPreference, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungle',
  MIDDLE: 'Mid',
  BOTTOM: 'Bot',
  UTILITY: 'Support',
  FILL: 'Fill',
};

const POSITION_PREF_OPTIONS: RankedPositionPreference[] = [
  'TOP',
  'JUNGLE',
  'MIDDLE',
  'BOTTOM',
  'UTILITY',
  'FILL',
];

const MODE_BADGE_LABELS: Record<PriorityMode, string> = {
  arena: 'Arena',
  'aram-mayhem': 'ARAM Mayhem',
  aram: 'ARAM',
  ranked: 'Ranked Solo/Duo',
};

const DELAY_OPTIONS = [
  { label: 'Instant', value: 0 },
  { label: '0.6s', value: 600 },
  { label: '1.2s', value: 1200 },
];

const RoleDropdown: React.FC<{
  label: string;
  value: RankedPositionPreference;
  options: RankedPositionPreference[];
  disabled?: boolean;
  onChange: (next: RankedPositionPreference) => void;
}> = ({ label, value, options, disabled = false, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex items-center gap-2">
      <span className="text-xs font-semibold text-[#9ea3ae]">{label}</span>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`min-w-[104px] px-2.5 py-1.5 rounded-lg bg-[#1c1d21] border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
          open
            ? 'border-[#c89b3c] text-[#f0e6d2]'
            : 'border-[#32353d] hover:border-[#4b4f5c] text-[#f0e6d2]'
        }`}
      >
        <span>{ROLE_LABELS[value]}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#8f949e] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#c89b3c]' : ''
          }`}
        />
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+6px)] z-40 min-w-[136px] rounded-lg border border-[#373a42] bg-[#1a1b20] shadow-[0_12px_28px_rgba(0,0,0,0.55)] py-1 overflow-hidden"
        >
          {options.map((role) => {
            const active = role === value;
            return (
              <button
                key={role}
                role="option"
                type="button"
                aria-selected={active}
                onClick={() => {
                  onChange(role);
                  setOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2a2417] text-[#e5be67]'
                    : 'text-[#d4d7de] hover:bg-[#25272f] hover:text-[#f0e6d2]'
                }`}
              >
                <span>{ROLE_LABELS[role]}</span>
                {active && <Check className="w-3.5 h-3.5 text-[#c89b3c]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('toggles');
  const [priorityMode, setPriorityMode] = useState<PriorityMode>('arena');
  const [friendsSubTab, setFriendsSubTab] = useState<FriendsSubTab>('list');
  const [selectedRankedRole, setSelectedRankedRole] =
    useState<RankedRole>('MIDDLE');
  const [logExpanded, setLogExpanded] = useState(false);
  const [config, setConfig] = useState<HelperConfig>(FALLBACK_CONFIG);
  const [status, setStatus] = useState<ClientStatus>(FALLBACK_STATUS);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [champions, setChampions] = useState<ChampionEntry[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updateCheckBanner, setUpdateCheckBanner] = useState<{
    kind: 'checking' | 'up-to-date' | 'error';
    message: string;
  } | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [draftOffer, setDraftOffer] = useState<ArenaDraftOffer | null>(null);
  const lastDraftActionIdRef = useRef<number | null>(null);

  // Auto-dismiss "up to date" update check banner after 4.5s
  useEffect(() => {
    if (updateCheckBanner?.kind !== 'up-to-date') return;
    const t = setTimeout(() => setUpdateCheckBanner(null), 4500);
    return () => clearTimeout(t);
  }, [updateCheckBanner]);

  // Sync audio module flag with persisted config
  useEffect(() => {
    setSoundEnabled(config.soundEnabled);
  }, [config.soundEnabled]);

  useEffect(() => {
    const api = window.arenaHelper;
    if (api) {
      void api.getConfig().then(setConfig);
      void api.getStatus().then(setStatus);
      void api.getLogs().then(setLogs);
      void api.getDraftOffer().then((offer) => {
        lastDraftActionIdRef.current = offer?.actionId ?? null;
        setDraftOffer(offer);
      });
      void api.getUpdateInfo().then((info) => {
        if (info?.updateAvailable) setUpdateInfo(info);
      });

      const unsubStatus = api.onStatusChange(setStatus);
      const unsubLog = api.onLog((entry) => {
        setLogs((prev) => [entry, ...prev].slice(0, 60));
        if (entry.level === 'success') {
          const msg = entry.message;
          if (
            msg.includes('Auto-accepted ready check') ||
            msg.includes('Auto-accepted lobby invite')
          ) {
            playSound('accept');
          } else if (msg.includes('Auto Play Again')) {
            playSound('playAgain');
          } else if (msg.startsWith('Banned ')) {
            playSound('ban');
          } else if (
            msg.startsWith('Picked ') ||
            msg.startsWith('Locked ') ||
            msg.startsWith('Drafted ') ||
            msg.includes('from ARAM bench')
          ) {
            playSound('lock');
          }
        }
      });
      const unsubUpdate = api.onUpdateAvailable((info) => {
        if (info.updateAvailable) {
          setUpdateInfo(info);
          setUpdateDismissed(false);
          setUpdateCheckBanner(null);
        }
      });
      const unsubUpdateStatus = api.onUpdateStatus((status) => {
        if (status.state === 'checking') {
          if (status.manual) {
            setUpdateCheckBanner({
              kind: 'checking',
              message: 'Checking for updates...',
            });
          }
          return;
        }
        const info = status.info;
        if (!info) {
          setUpdateCheckBanner(null);
          return;
        }
        if (info.updateAvailable) {
          setUpdateInfo(info);
          setUpdateDismissed(false);
          setUpdateCheckBanner(null);
        } else if (status.manual) {
          if (info.error) {
            setUpdateCheckBanner({
              kind: 'error',
              message: info.error,
            });
          } else {
            setUpdateCheckBanner({
              kind: 'up-to-date',
              message: `You're up to date (v${info.currentVersion}).`,
            });
          }
        }
      });
      const unsubDraft = api.onDraftOffer((offer) => {
        if (offer && offer.actionId !== lastDraftActionIdRef.current) {
          playSound('draftOffer');
        }
        lastDraftActionIdRef.current = offer?.actionId ?? null;
        setDraftOffer(offer);
      });
      return () => {
        unsubStatus();
        unsubLog();
        unsubUpdate();
        unsubUpdateStatus();
        unsubDraft();
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    let active = true;
    fetchChampions()
      .then(({ champions: list }) => {
        if (!active) return;
        setChampions(list);
        setCatalogError(null);
        void window.arenaHelper?.setChampionNames(
          list.map((c) => ({ id: c.id, name: c.name, key: c.key }))
        );
      })
      .catch(() => {
        if (!active) return;
        setCatalogError('Champion list could not load. No Ban and Bravery still work.');
      });
    return () => {
      active = false;
    };
  }, []);

  const patchConfig = (patch: Partial<HelperConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    void window.arenaHelper?.updateConfig(patch).then(setConfig);
  };

  const handleToggleSound = () => {
    const next = !config.soundEnabled;
    setSoundEnabled(next);
    patchConfig({ soundEnabled: next });
    if (next) {
      playSound('preset', true);
    }
  };

  const handleApplyPreset = (preset: PriorityPreset) => {
    if (preset.mode === 'arena') {
      patchConfig({
        banPriority: [...preset.banPriority],
        pickPriority: [...preset.pickPriority],
      });
    } else if (preset.mode === 'aram-mayhem') {
      patchConfig({
        aramMayhemPickPriority: [...preset.pickPriority],
      });
    } else if (preset.mode === 'aram') {
      patchConfig({
        aramPickPriority: [...preset.pickPriority],
      });
    } else if (preset.mode === 'ranked' && preset.role) {
      const current =
        config.rankedRolePriorities ?? createEmptyRankedRolePriorities();
      patchConfig({
        rankedRolePriorities: {
          ...current,
          [preset.role]: {
            banPriority: [...preset.banPriority],
            pickPriority: [...preset.pickPriority],
          },
        },
      });
    }
  };

  const handleSavePresets = (priorityPresets: PriorityPreset[]) => {
    patchConfig({ priorityPresets });
  };

  const updateRankedRolePriority = (
    role: RankedRole,
    field: 'banPriority' | 'pickPriority',
    next: number[]
  ) => {
    const current =
      config.rankedRolePriorities ?? createEmptyRankedRolePriorities();
    patchConfig({
      rankedRolePriorities: {
        ...current,
        [role]: {
          ...current[role],
          [field]: next,
        },
      },
    });
  };

  const handlePrimaryRoleChange = (nextPrimary: RankedPositionPreference) => {
    if (nextPrimary === 'FILL') {
      patchConfig({
        rankedPrimaryRole: 'FILL',
        rankedSecondaryRole: 'FILL',
      });
      return;
    }
    // If new primary matches current secondary, swap secondary to previous primary (or fallback)
    const nextSecondary =
      config.rankedSecondaryRole === nextPrimary
        ? config.rankedPrimaryRole !== 'FILL' &&
          config.rankedPrimaryRole !== nextPrimary
          ? config.rankedPrimaryRole
          : 'FILL'
        : config.rankedSecondaryRole;
    patchConfig({
      rankedPrimaryRole: nextPrimary,
      rankedSecondaryRole: nextSecondary,
    });
  };

  const handleSecondaryRoleChange = (
    nextSecondary: RankedPositionPreference
  ) => {
    if (nextSecondary === config.rankedPrimaryRole && nextSecondary !== 'FILL') {
      patchConfig({
        rankedPrimaryRole: config.rankedSecondaryRole,
        rankedSecondaryRole: nextSecondary,
      });
      return;
    }
    patchConfig({ rankedSecondaryRole: nextSecondary });
  };

  const handleClearLogs = () => {
    setLogs([]);
    void window.arenaHelper?.clearLogs();
  };

  const handleInstallUpdate = async () => {
    const api = window.arenaHelper;
    if (!api || updating) return;
    setUpdating(true);
    setUpdateError(null);
    try {
      const res = await api.installUpdate();
      if (!res.ok) {
        setUpdateError(res.error ?? 'Update failed.');
      }
    } finally {
      setUpdating(false);
    }
  };

  const arenaRealPickCount = config.pickPriority.filter((id) => id > 0).length;
  const canEnableDraftPick = arenaRealPickCount >= 10;

  const latestLog = logs[0] ?? null;

  return (
    <div className="h-full flex flex-col bg-[#121315] text-[#f0e6d2] overflow-hidden border border-[#282a30]">
      {/* Symmetric Frameless Titlebar */}
      <header className="titlebar-drag h-12 px-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[#24262b] bg-[#16171a] shrink-0">
        {/* Left: App Logo + Name */}
        <div className="flex items-center gap-2.5 min-w-0 justify-self-start">
          <img
            src="./logo.png"
            alt=""
            draggable={false}
            className="w-6 h-6 rounded-md object-cover shrink-0 pointer-events-none"
          />
          <h1 className="font-display text-sm font-bold tracking-wider text-[#f0e6d2] truncate">
            Client Tools
          </h1>
        </div>

        {/* Center: Live Client Status Pill */}
        <div
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1c1d21] border border-[#2b2d34] text-xs leading-none max-w-[360px]"
          title={
            status.connected
              ? 'Connected to League Client'
              : 'Waiting for League Client'
          }
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: status.connected ? '#0ac8b9' : '#636770',
            }}
          />
          {status.connected ? (
            <>
              <span className="font-medium text-[#e6e8ec] truncate">
                {status.summonerName ?? 'Connected'}
              </span>
              {status.phase !== 'None' && (
                <>
                  <span className="h-3 w-px bg-[#32353d] shrink-0" />
                  <span className="text-[#9ea3ae] shrink-0">
                    {status.phase}
                  </span>
                </>
              )}
              {(status.activeMode || status.isArena) && (
                <>
                  <span className="h-3 w-px bg-[#32353d] shrink-0" />
                  <span className="font-medium text-[#e5be67] shrink-0">
                    {status.activeMode
                      ? MODE_BADGE_LABELS[status.activeMode]
                      : 'Arena'}
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="text-[#8f949e]">Waiting for League</span>
          )}
        </div>

        {/* Right: Sound Toggle & Window Controls */}
        <div className="titlebar-no-drag flex items-center gap-1 justify-self-end">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={
              config.soundEnabled
                ? 'Mute sound notifications'
                : 'Enable sound notifications'
            }
            title={
              config.soundEnabled
                ? 'Sound notifications on (click to mute)'
                : 'Sound notifications muted (click to enable)'
            }
            className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              config.soundEnabled
                ? 'text-[#c89b3c] hover:text-[#e5be67] hover:bg-[#25272c]'
                : 'text-[#6d717a] hover:text-[#f0e6d2] hover:bg-[#25272c]'
            }`}
          >
            {config.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
          <span className="h-3.5 w-px bg-[#2b2d34] mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => window.arenaHelper?.windowMinimize()}
            aria-label="Minimize window"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#8f949e] hover:text-[#f0e6d2] hover:bg-[#25272c] transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => window.arenaHelper?.windowClose()}
            aria-label="Minimize to tray"
            title="Minimize to system tray"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#8f949e] hover:text-[#f0e6d2] hover:bg-[#361d25] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav
        role="tablist"
        aria-label="Helper sections"
        className="px-5 pt-3 border-b border-[#24262b] bg-[#16171a] flex items-center gap-6 shrink-0"
      >
        <button
          role="tab"
          type="button"
          aria-selected={activeTab === 'toggles'}
          onClick={() => setActiveTab('toggles')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'toggles'
              ? 'border-[#c89b3c] text-[#f0e6d2]'
              : 'border-transparent text-[#8f949e] hover:text-[#c4c7cf]'
          }`}
        >
          Toggles
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === 'priority'}
          onClick={() => setActiveTab('priority')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'priority'
              ? 'border-[#c89b3c] text-[#f0e6d2]'
              : 'border-transparent text-[#8f949e] hover:text-[#c4c7cf]'
          }`}
        >
          Pick &amp; Ban Priority
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === 'utilities'}
          onClick={() => setActiveTab('utilities')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'utilities'
              ? 'border-[#c89b3c] text-[#f0e6d2]'
              : 'border-transparent text-[#8f949e] hover:text-[#c4c7cf]'
          }`}
        >
          Utilities
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === 'friends'}
          onClick={() => setActiveTab('friends')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'friends'
              ? 'border-[#c89b3c] text-[#f0e6d2]'
              : 'border-transparent text-[#8f949e] hover:text-[#c4c7cf]'
          }`}
        >
          Friends
        </button>
      </nav>

      {/* Secondary Navigation Bar (Subtabs attached directly below main nav) */}
      {activeTab === 'priority' && (
        <div
          role="tablist"
          aria-label="Game mode priority lists"
          className="px-5 border-b border-[#24262b] bg-[#141518] flex items-center justify-between gap-4 shrink-0"
        >
          <div className="flex items-center gap-5">
            {PRIORITY_MODE_TABS.map((tab) => {
              const active = priorityMode === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setPriorityMode(tab.id)}
                  className={`py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#c89b3c] text-[#e5be67]'
                      : 'border-transparent text-[#8f949e] hover:text-[#f0e6d2]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {config.arenaOnly && priorityMode !== 'arena' && (
            <button
              type="button"
              onClick={() => patchConfig({ arenaOnly: false })}
              className="text-xs text-[#e5be67] hover:underline underline-offset-4 cursor-pointer shrink-0"
            >
              Arena Only is on — click to enable
            </button>
          )}
        </div>
      )}

      {activeTab === 'friends' && (
        <div
          role="tablist"
          aria-label="Friends sections"
          className="px-5 border-b border-[#24262b] bg-[#141518] flex items-center gap-5 shrink-0"
        >
          <button
            role="tab"
            type="button"
            aria-selected={friendsSubTab === 'list'}
            onClick={() => setFriendsSubTab('list')}
            className={`py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              friendsSubTab === 'list'
                ? 'border-[#c89b3c] text-[#e5be67]'
                : 'border-transparent text-[#8f949e] hover:text-[#f0e6d2]'
            }`}
          >
            List
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={friendsSubTab === 'automation'}
            onClick={() => setFriendsSubTab('automation')}
            className={`py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              friendsSubTab === 'automation'
                ? 'border-[#c89b3c] text-[#e5be67]'
                : 'border-transparent text-[#8f949e] hover:text-[#f0e6d2]'
            }`}
          >
            Automation
          </button>
        </div>
      )}

      {/* Manual Update Check Feedback Banner */}
      {updateCheckBanner && (
        <div
          className={`px-5 py-2 border-b flex items-center justify-between gap-3 shrink-0 text-xs ${
            updateCheckBanner.kind === 'error'
              ? 'border-[#e04f5f]/40 bg-[#2a1720] text-[#f5b4bc]'
              : updateCheckBanner.kind === 'up-to-date'
                ? 'border-[#0ac8b9]/35 bg-[#112426] text-[#8ef0e8]'
                : 'border-[#2b2d34] bg-[#1a1b20] text-[#c4c7cf]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {updateCheckBanner.kind === 'checking' ? (
              <Loader2 className="w-3.5 h-3.5 text-[#c89b3c] animate-spin shrink-0" />
            ) : updateCheckBanner.kind === 'up-to-date' ? (
              <Check className="w-3.5 h-3.5 text-[#0ac8b9] shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#f28b97] shrink-0" />
            )}
            <span className="font-medium truncate">
              {updateCheckBanner.message}
            </span>
          </div>
          {updateCheckBanner.kind !== 'checking' && (
            <button
              type="button"
              onClick={() => setUpdateCheckBanner(null)}
              aria-label="Dismiss update status"
              className="p-0.5 rounded opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* One-Click GitHub Releases Update Banner */}
      {updateInfo?.updateAvailable && !updateDismissed && (
        <div className="px-5 py-2 border-b border-[#3a311d] bg-[#211d13] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Download className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
            <span className="text-[#f0e6d2] font-medium truncate">
              Client Tools v{updateInfo.latestVersion} is available
            </span>
            <span className="text-[#9e937c] shrink-0">
              (current v{updateInfo.currentVersion})
            </span>
            {updateError && (
              <span className="text-[#f28b97] truncate">· {updateError}</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void window.arenaHelper?.openReleasePage()}
              className="text-xs text-[#c4c7cf] hover:text-[#f0e6d2] underline underline-offset-4 cursor-pointer"
            >
              Notes
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleInstallUpdate()}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {updating
                ? 'Downloading...'
                : updateInfo.canSelfUpdate
                  ? 'Update Now'
                  : 'Download'}
            </button>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              aria-label="Dismiss update banner"
              className="p-0.5 rounded text-[#8f949e] hover:text-[#f0e6d2] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Tab Panel */}
      <main
        role="tabpanel"
        className="flex-1 min-h-0 flex flex-col overflow-hidden px-6 py-5"
      >
        {activeTab === 'toggles' ? (
          <div className="flex-1 min-h-0 overflow-y-auto arena-scroll max-w-[760px] w-full mx-auto px-2">
            {/* Automation Toggles */}
            <div className="divide-y divide-[#24262b]">
              <ToggleSwitch
                checked={config.autoAccept}
                onChange={(autoAccept) => patchConfig({ autoAccept })}
                label="Auto-Accept Match"
                description="Accepts ready checks automatically when queue pops."
                accent="teal"
              />

              <ToggleSwitch
                checked={config.autoBanEnabled}
                onChange={(autoBanEnabled) => patchConfig({ autoBanEnabled })}
                label="Auto-Ban"
                description="Bans the first available entry from your Ban Priority list."
                accent="crimson"
                meta={
                  <button
                    type="button"
                    onClick={() => setActiveTab('priority')}
                    className="text-xs text-[#8f949e] hover:text-[#e5be67] underline underline-offset-4 cursor-pointer"
                  >
                    {config.banPriority.length === 0
                      ? 'Add bans'
                      : `${config.banPriority.length} in list`}
                  </button>
                }
              />

              {/* Pick Mode: Compact flat row with segmented control + nested sub-options */}
              <div>
                <div className="flex items-center justify-between gap-4 py-3.5 pr-1">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[15px] font-semibold text-[#f0e6d2] leading-snug">
                        Champion Pick
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPriorityMode('arena');
                          setActiveTab('priority');
                        }}
                        className="text-xs text-[#8f949e] hover:text-[#e5be67] underline underline-offset-4 cursor-pointer"
                      >
                        {config.pickPriority.length === 0
                          ? 'Add picks'
                          : `${config.pickPriority.length} in list`}
                      </button>
                      {!canEnableDraftPick && (
                        <span className="text-xs text-[#7d828d]">
                          · {arenaRealPickCount}/10 for Draft 3
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[#8f949e] mt-0.5 leading-snug">
                      {config.draftPickEnabled
                        ? 'Pops up 3 random open Arena champions (+ Bravery) to click and lock.'
                        : config.autoPickEnabled
                          ? config.randomizePick
                            ? 'Locks in a random open champion from your Pick list.'
                            : 'Locks in the first open champion from your Pick Priority list.'
                          : 'Off — choose your champion manually in Champion Select.'}
                    </p>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Champion pick mode"
                    className="flex items-center gap-1 bg-[#1c1d21] p-1 rounded-lg border border-[#30333b] shrink-0"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={
                        !config.autoPickEnabled && !config.draftPickEnabled
                      }
                      onClick={() =>
                        patchConfig({
                          autoPickEnabled: false,
                          draftPickEnabled: false,
                        })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        !config.autoPickEnabled && !config.draftPickEnabled
                          ? 'bg-[#2e313a] text-[#f0e6d2]'
                          : 'text-[#8f949e] hover:text-[#f0e6d2]'
                      }`}
                    >
                      Off
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={config.autoPickEnabled}
                      onClick={() =>
                        patchConfig({
                          autoPickEnabled: true,
                          draftPickEnabled: false,
                        })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        config.autoPickEnabled
                          ? 'bg-[#c89b3c] text-[#121315]'
                          : 'text-[#8f949e] hover:text-[#f0e6d2]'
                      }`}
                    >
                      Auto-Pick
                    </button>
                    <button
                      type="button"
                      role="radio"
                      disabled={!canEnableDraftPick && !config.draftPickEnabled}
                      aria-checked={config.draftPickEnabled}
                      title={
                        canEnableDraftPick
                          ? 'Pop up 3 random open Arena champions (+ Bravery)'
                          : `Requires at least 10 Arena champions (${arenaRealPickCount}/10)`
                      }
                      onClick={() =>
                        patchConfig({
                          draftPickEnabled: true,
                          autoPickEnabled: false,
                        })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        config.draftPickEnabled
                          ? 'bg-[#c89b3c] text-[#121315]'
                          : 'text-[#8f949e] hover:text-[#f0e6d2]'
                      }`}
                    >
                      Arena Draft 3
                    </button>
                  </div>
                </div>

                {/* Shared Pick Sub-Options */}
                <ToggleSwitch
                  checked={config.randomizePick}
                  onChange={(randomizePick) => patchConfig({ randomizePick })}
                  disabled={!config.autoPickEnabled}
                  nestLevel={1}
                  label="Randomize Pick"
                  description="Picks randomly from your Pick list when Auto-Pick is on."
                  accent="gold"
                />

                <ToggleSwitch
                  checked={config.openExodiaOnPick}
                  onChange={(openExodiaOnPick) =>
                    patchConfig({ openExodiaOnPick })
                  }
                  disabled={!config.autoPickEnabled && !config.draftPickEnabled}
                  nestLevel={1}
                  label="Open Exodia Build"
                  description="Opens main Exodia builds and MetaSrc Arena tabs once your champion locks in."
                  accent="gold"
                />
              </div>

              <ToggleSwitch
                checked={config.autoPlayAgain}
                onChange={(autoPlayAgain) => patchConfig({ autoPlayAgain })}
                label="Auto Play Again"
                description="Skips post-game screens and returns straight to the lobby after a match."
                accent="teal"
              />
            </div>

            {/* Behavior Controls */}
            <div className="mt-4 pt-3 border-t border-[#30333b] divide-y divide-[#24262b]">
              <ToggleSwitch
                checked={config.arenaOnly}
                onChange={(arenaOnly) => patchConfig({ arenaOnly })}
                label="Arena Only"
                description="When on, Auto-Ban and Auto-Pick only run in Arena. Turn off to also use your ARAM Mayhem, ARAM, and Ranked Solo/Duo lists."
                accent="gold"
              />

              <div className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <div className="text-[15px] font-semibold text-[#f0e6d2]">
                    Lock-in Delay
                  </div>
                  <p className="text-[13px] text-[#8f949e] mt-0.5">
                    Brief pause before locking your ban or pick.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-[#1c1d21] p-1 rounded-lg border border-[#30333b] shrink-0">
                  {DELAY_OPTIONS.map((opt) => {
                    const active = config.actionDelayMs === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => patchConfig({ actionDelayMs: opt.value })}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#c89b3c] text-[#121315]'
                            : 'text-[#8f949e] hover:text-[#f0e6d2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'priority' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {catalogError && (
              <div className="px-3 py-2 rounded-lg bg-[#2a1720] border border-[#e04f5f]/40 text-xs text-[#f5b4bc] shrink-0">
                {catalogError}
              </div>
            )}

            {priorityMode === 'arena' ? (
              <>
                <PresetsBar
                  mode="arena"
                  hasBans
                  banPriority={config.banPriority}
                  pickPriority={config.pickPriority}
                  presets={config.priorityPresets ?? []}
                  onApplyPreset={handleApplyPreset}
                  onSavePresets={handleSavePresets}
                />
                <div className="flex-1 min-h-0 grid grid-cols-2 gap-6">
                  <PriorityColumn
                    mode="ban"
                    title="Arena Ban Priority"
                    enabled={config.autoBanEnabled}
                    priorityIds={config.banPriority}
                    onChangePriority={(banPriority) =>
                      patchConfig({ banPriority })
                    }
                    champions={champions}
                    specialEntry={NO_BAN_ENTRY}
                    specialDescription="skip banning"
                  />

                  <PriorityColumn
                    mode="pick"
                    title="Arena Pick Priority"
                    enabled={config.autoPickEnabled}
                    priorityIds={config.pickPriority}
                    onChangePriority={(pickPriority) =>
                      patchConfig({ pickPriority })
                    }
                    champions={champions}
                    specialEntry={BRAVERY_ENTRY}
                    specialDescription="random Arena pick"
                  />
                </div>
              </>
            ) : priorityMode === 'aram-mayhem' ? (
              <div className="flex-1 min-h-0 max-w-[520px] w-full mx-auto flex flex-col gap-3">
                <PresetsBar
                  mode="aram-mayhem"
                  hasBans={false}
                  banPriority={[]}
                  pickPriority={config.aramMayhemPickPriority}
                  presets={config.priorityPresets ?? []}
                  onApplyPreset={handleApplyPreset}
                  onSavePresets={handleSavePresets}
                />
                <PriorityColumn
                  mode="pick"
                  title="ARAM Mayhem Pick (Take) Priority"
                  enabled={config.autoPickEnabled && !config.arenaOnly}
                  priorityIds={config.aramMayhemPickPriority}
                  onChangePriority={(aramMayhemPickPriority) =>
                    patchConfig({ aramMayhemPickPriority })
                  }
                  champions={champions}
                  emptyDescription="Add champions in priority order. Automatically grabs higher-priority champions off the bench."
                />
              </div>
            ) : priorityMode === 'aram' ? (
              <div className="flex-1 min-h-0 max-w-[520px] w-full mx-auto flex flex-col gap-3">
                <PresetsBar
                  mode="aram"
                  hasBans={false}
                  banPriority={[]}
                  pickPriority={config.aramPickPriority}
                  presets={config.priorityPresets ?? []}
                  onApplyPreset={handleApplyPreset}
                  onSavePresets={handleSavePresets}
                />
                <PriorityColumn
                  mode="pick"
                  title="ARAM Pick (Take) Priority"
                  enabled={config.autoPickEnabled && !config.arenaOnly}
                  priorityIds={config.aramPickPriority}
                  onChangePriority={(aramPickPriority) =>
                    patchConfig({ aramPickPriority })
                  }
                  champions={champions}
                  emptyDescription="Add champions in priority order. Automatically grabs higher-priority champions off the bench."
                />
              </div>
            ) : (
              /* Ranked Solo/Duo: Primary/Secondary Role Prefs + Role-Specific Ban & Pick */
              <div className="flex-1 min-h-0 flex flex-col gap-3">
                <PresetsBar
                  mode="ranked"
                  role={selectedRankedRole}
                  hasBans
                  banPriority={
                    config.rankedRolePriorities?.[selectedRankedRole]
                      ?.banPriority ?? []
                  }
                  pickPriority={
                    config.rankedRolePriorities?.[selectedRankedRole]
                      ?.pickPriority ?? []
                  }
                  presets={config.priorityPresets ?? []}
                  onApplyPreset={handleApplyPreset}
                  onSavePresets={handleSavePresets}
                />
                <div className="px-3.5 py-2.5 rounded-lg border border-[#2a2c33] bg-[#17181c] flex items-center justify-between gap-4 flex-wrap shrink-0">
                  <div className="flex items-center gap-4 flex-wrap">
                    <RoleDropdown
                      label="Primary"
                      value={config.rankedPrimaryRole}
                      options={POSITION_PREF_OPTIONS}
                      onChange={handlePrimaryRoleChange}
                    />

                    <RoleDropdown
                      label="Secondary"
                      value={
                        config.rankedPrimaryRole === 'FILL'
                          ? 'FILL'
                          : config.rankedSecondaryRole
                      }
                      disabled={config.rankedPrimaryRole === 'FILL'}
                      options={POSITION_PREF_OPTIONS.filter(
                        (role) =>
                          role === 'FILL' || role !== config.rankedPrimaryRole
                      )}
                      onChange={handleSecondaryRoleChange}
                    />
                  </div>

                  {/* Role sub-selector for editing Ban/Pick lists */}
                  <div
                    role="tablist"
                    aria-label="Ranked role priority lists"
                    className="inline-flex items-center gap-1 bg-[#1c1d21] p-1 rounded-lg border border-[#2a2c33]"
                  >
                    {RANKED_ROLES.map((role) => {
                      const active = selectedRankedRole === role;
                      const lists = config.rankedRolePriorities?.[role];
                      const count =
                        (lists?.banPriority?.length ?? 0) +
                        (lists?.pickPriority?.length ?? 0);
                      return (
                        <button
                          key={role}
                          role="tab"
                          type="button"
                          aria-selected={active}
                          onClick={() => setSelectedRankedRole(role)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                            active
                              ? 'bg-[#c89b3c] text-[#121315]'
                              : 'text-[#8f949e] hover:text-[#f0e6d2]'
                          }`}
                        >
                          <span>{ROLE_LABELS[role]}</span>
                          {count > 0 && (
                            <span
                              className={`text-[10px] px-1 rounded tabular-nums ${
                                active
                                  ? 'bg-[#121315]/20 text-[#121315]'
                                  : 'bg-[#282b33] text-[#c4c7cf]'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-2 gap-6">
                  <PriorityColumn
                    mode="ban"
                    title={`${ROLE_LABELS[selectedRankedRole]} Ban Priority`}
                    enabled={config.autoBanEnabled && !config.arenaOnly}
                    priorityIds={
                      config.rankedRolePriorities?.[selectedRankedRole]
                        ?.banPriority ?? []
                    }
                    onChangePriority={(next) =>
                      updateRankedRolePriority(
                        selectedRankedRole,
                        'banPriority',
                        next
                      )
                    }
                    champions={champions}
                    specialEntry={NO_BAN_ENTRY}
                    specialDescription="skip banning"
                  />

                  <PriorityColumn
                    mode="pick"
                    title={`${ROLE_LABELS[selectedRankedRole]} Pick Priority`}
                    enabled={config.autoPickEnabled && !config.arenaOnly}
                    priorityIds={
                      config.rankedRolePriorities?.[selectedRankedRole]
                        ?.pickPriority ?? []
                    }
                    onChangePriority={(next) =>
                      updateRankedRolePriority(
                        selectedRankedRole,
                        'pickPriority',
                        next
                      )
                    }
                    champions={champions}
                    emptyDescription={`Add ${ROLE_LABELS[selectedRankedRole]} champions in priority order for Ranked Solo/Duo.`}
                  />
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'friends' ? (
          <FriendsTab
            connected={status.connected}
            config={config}
            subTab={friendsSubTab}
            onChangeSubTab={setFriendsSubTab}
            onPatchConfig={patchConfig}
          />
        ) : (
          <UtilitiesTab connected={status.connected} />
        )}
      </main>

      {/* Progressive-Disclosure Activity Footer */}
      <footer className="border-t border-[#24262b] bg-[#16171a] shrink-0">
        <div className="h-9 px-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setLogExpanded((v) => !v)}
            className="flex items-center gap-2 min-w-0 text-xs text-[#8f949e] hover:text-[#f0e6d2] transition-colors cursor-pointer"
          >
            <ChevronUp
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                logExpanded ? 'rotate-180' : ''
              }`}
            />
            <span className="truncate">
              {latestLog ? (
                <>
                  <span className="tabular-nums text-[#6d717a] mr-2">
                    {latestLog.timestamp}
                  </span>
                  <span
                    className={
                      latestLog.level === 'success'
                        ? 'text-[#5ce8dc]'
                        : latestLog.level === 'warn'
                          ? 'text-[#e5be67]'
                          : latestLog.level === 'error'
                            ? 'text-[#f28b97]'
                            : 'text-[#c4c7cf]'
                    }
                  >
                    {latestLog.message}
                  </span>
                </>
              ) : (
                'Activity log'
              )}
            </span>
          </button>

          {logExpanded && logs.length > 0 && (
            <button
              type="button"
              onClick={handleClearLogs}
              className="text-xs text-[#8f949e] hover:text-[#f0e6d2] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>

        <div className="drawer-collapse" data-open={logExpanded}>
          <div className="drawer-collapse-inner">
            <div className="h-28 overflow-y-auto arena-scroll px-5 pb-3 pt-1.5 border-t border-[#202227] space-y-1 text-xs">
              {logs.length === 0 ? (
                <div className="text-[#8f949e]">No events yet.</div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex items-baseline gap-2.5">
                    <span className="text-[11px] text-[#6d717a] tabular-nums shrink-0">
                      {entry.timestamp}
                    </span>
                    <span
                      className={
                        entry.level === 'success'
                          ? 'text-[#5ce8dc]'
                          : entry.level === 'warn'
                            ? 'text-[#e5be67]'
                            : entry.level === 'error'
                              ? 'text-[#f28b97]'
                              : 'text-[#c4c7cf]'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* Force-Opened Arena Draft 3 Picker Overlay */}
      {draftOffer && (
        <ArenaDraftModal
          offer={draftOffer}
          champions={champions}
          onSelect={async (championId) => {
            const res = await window.arenaHelper?.selectDraftChampion(
              draftOffer.actionId,
              championId
            );
            return res ?? { ok: false, error: 'Client Helper API unavailable.' };
          }}
        />
      )}
    </div>
  );
};

export default App;
