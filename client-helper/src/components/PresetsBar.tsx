import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Check, ChevronDown, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { PriorityMode, PriorityPreset, RankedRole } from '../types';
import { playSound } from '../sound';

interface PresetsBarProps {
  mode: PriorityMode;
  role?: RankedRole;
  hasBans: boolean;
  banPriority: number[];
  pickPriority: number[];
  presets: PriorityPreset[];
  onApplyPreset: (preset: PriorityPreset) => void;
  onSavePresets: (next: PriorityPreset[]) => void;
}

function arraysEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function createPresetId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const PresetsBar: React.FC<PresetsBarProps> = ({
  mode,
  role,
  hasBans,
  banPriority,
  pickPriority,
  presets,
  onApplyPreset,
  onSavePresets,
}) => {
  const [open, setOpen] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scopedPresets = useMemo(
    () =>
      presets.filter((p) => {
        if (p.mode !== mode) return false;
        if (mode === 'ranked') return p.role === role;
        return true;
      }),
    [presets, mode, role]
  );

  // Reset transient state when switching mode/role tabs
  useEffect(() => {
    setOpen(false);
    setSavingNew(false);
    setNameDraft('');
    setLastSelectedId(null);
  }, [mode, role]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (savingNew) {
      inputRef.current?.focus();
    }
  }, [savingNew]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const matchedPreset = useMemo(
    () =>
      scopedPresets.find((p) => {
        const pickMatch = arraysEqual(p.pickPriority, pickPriority);
        if (!hasBans) return pickMatch;
        return pickMatch && arraysEqual(p.banPriority, banPriority);
      }) ?? null,
    [scopedPresets, banPriority, pickPriority, hasBans]
  );

  const selectedPreset = useMemo(
    () =>
      matchedPreset ??
      scopedPresets.find((p) => p.id === lastSelectedId) ??
      null,
    [matchedPreset, scopedPresets, lastSelectedId]
  );

  const isDirty = selectedPreset !== null && matchedPreset === null;

  const handleSaveNew = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) return;

    const existing = scopedPresets.find(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase()
    );

    const nextPreset: PriorityPreset = existing
      ? {
          ...existing,
          name: trimmed,
          banPriority: hasBans ? [...banPriority] : [],
          pickPriority: [...pickPriority],
        }
      : {
          id: createPresetId(),
          name: trimmed,
          mode,
          ...(mode === 'ranked' && role ? { role } : {}),
          banPriority: hasBans ? [...banPriority] : [],
          pickPriority: [...pickPriority],
          createdAt: new Date().toISOString(),
        };

    const nextAll = existing
      ? presets.map((p) => (p.id === existing.id ? nextPreset : p))
      : [...presets, nextPreset];

    onSavePresets(nextAll);
    setLastSelectedId(nextPreset.id);
    setSavingNew(false);
    setNameDraft('');
    setNotice(existing ? `Updated "${trimmed}"` : `Saved "${trimmed}"`);
    playSound('preset');
  };

  const handleOverwriteSelected = () => {
    if (!selectedPreset) return;
    const updated: PriorityPreset = {
      ...selectedPreset,
      banPriority: hasBans ? [...banPriority] : [],
      pickPriority: [...pickPriority],
    };
    onSavePresets(
      presets.map((p) => (p.id === selectedPreset.id ? updated : p))
    );
    setNotice(`Updated "${selectedPreset.name}"`);
    playSound('preset');
  };

  const handleApply = (preset: PriorityPreset) => {
    onApplyPreset(preset);
    setLastSelectedId(preset.id);
    setOpen(false);
    setNotice(`Loaded "${preset.name}"`);
    playSound('preset');
  };

  const handleDelete = (preset: PriorityPreset) => {
    onSavePresets(presets.filter((p) => p.id !== preset.id));
    if (lastSelectedId === preset.id) {
      setLastSelectedId(null);
    }
    setNotice(`Deleted "${preset.name}"`);
  };

  const formatCounts = (preset: PriorityPreset) => {
    if (hasBans) {
      return `${preset.banPriority.length}B / ${preset.pickPriority.length}P`;
    }
    return `${preset.pickPriority.length}P`;
  };

  return (
    <div className="px-3.5 py-2 rounded-lg border border-[#2a2c33] bg-[#17181c] flex items-center justify-between gap-3 flex-wrap shrink-0">
      <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ea3ae] shrink-0">
          <Bookmark className="w-3.5 h-3.5 text-[#c89b3c]" />
          Presets
        </span>

        {/* Preset Picker Dropdown */}
        <div ref={containerRef} className="relative">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={`min-w-[180px] max-w-[260px] px-2.5 py-1.5 rounded-lg bg-[#1c1d21] border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              open
                ? 'border-[#c89b3c] text-[#f0e6d2]'
                : 'border-[#32353d] hover:border-[#4b4f5c] text-[#f0e6d2]'
            }`}
          >
            <span className="truncate">
              {selectedPreset
                ? `${selectedPreset.name}${isDirty ? ' *' : ''}`
                : scopedPresets.length === 0
                  ? 'No saved presets'
                  : 'Load preset...'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#8f949e] shrink-0 transition-transform duration-150 ${
                open ? 'rotate-180 text-[#c89b3c]' : ''
              }`}
            />
          </button>

          {open && (
            <div
              role="listbox"
              className="absolute left-0 top-[calc(100%+6px)] z-40 min-w-[240px] max-w-[320px] rounded-lg border border-[#373a42] bg-[#1a1b20] shadow-[0_12px_28px_rgba(0,0,0,0.55)] py-1 overflow-hidden"
            >
              {scopedPresets.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-[#8f949e]">
                  Save your current {hasBans ? 'bans & picks' : 'picks'} to swap lists in one click.
                </div>
              ) : (
                scopedPresets.map((preset) => {
                  const isActive = matchedPreset?.id === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 transition-colors ${
                        isActive
                          ? 'bg-[#2a2417] text-[#e5be67]'
                          : 'text-[#d4d7de] hover:bg-[#25272f] hover:text-[#f0e6d2]'
                      }`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => handleApply(preset)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                      >
                        <span className="truncate font-medium">
                          {preset.name}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] tabular-nums text-[#8f949e]">
                            {formatCounts(preset)}
                          </span>
                          {isActive && (
                            <Check className="w-3.5 h-3.5 text-[#c89b3c]" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete preset ${preset.name}`}
                        title={`Delete "${preset.name}"`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(preset);
                        }}
                        className="p-1 rounded text-[#7d828d] hover:text-[#f28b97] hover:bg-[#2e1a21] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Update active preset if modified */}
        {isDirty && selectedPreset && (
          <button
            type="button"
            onClick={handleOverwriteSelected}
            title={`Update "${selectedPreset.name}" with current list`}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#c89b3c]/40 bg-[#2a2417] text-xs font-semibold text-[#e5be67] hover:bg-[#342c1c] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Update
          </button>
        )}

        {notice && (
          <span className="text-xs text-[#5ce8dc] font-medium truncate">
            {notice}
          </span>
        )}
      </div>

      {/* Save Current As New Preset */}
      <div className="flex items-center gap-1.5 shrink-0">
        {savingNew ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveNew();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSavingNew(false);
                  setNameDraft('');
                }
              }}
              placeholder={hasBans ? 'e.g. Random ADC' : 'Preset name...'}
              maxLength={40}
              className="w-40 px-2.5 py-1 rounded-md bg-[#121315] border border-[#c89b3c]/60 text-xs text-[#f0e6d2] placeholder:text-[#6d717a] focus:outline-none focus:border-[#c89b3c]"
            />
            <button
              type="submit"
              disabled={!nameDraft.trim()}
              className="px-2.5 py-1 rounded-md bg-[#c89b3c] hover:bg-[#d8ab4c] text-[#121315] text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              aria-label="Cancel saving preset"
              onClick={() => {
                setSavingNew(false);
                setNameDraft('');
              }}
              className="p-1 rounded-md text-[#8f949e] hover:text-[#f0e6d2] hover:bg-[#25272c] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setSavingNew(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1c1d21] border border-[#32353d] hover:border-[#c89b3c]/70 text-xs font-semibold text-[#f0e6d2] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#c89b3c]" />
            Save Preset
          </button>
        )}
      </div>
    </div>
  );
};
