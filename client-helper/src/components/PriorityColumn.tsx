import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Dice5,
  GripVertical,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ChampionEntry } from '../types';

interface PriorityColumnProps {
  mode: 'ban' | 'pick';
  title: string;
  enabled: boolean;
  priorityIds: number[];
  onChangePriority: (next: number[]) => void;
  champions: ChampionEntry[];
  specialEntry?: ChampionEntry;
  specialDescription?: string;
  emptyDescription?: string;
}

interface DragState {
  fromIndex: number;
  currentIndex: number;
  startY: number;
  startScrollTop: number;
  lastClientY: number;
  offsetY: number;
  stride: number;
  pointerId: number;
}

const AUTO_SCROLL_EDGE_PX = 52;
const BRAVERY_ICON_URL =
  'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-champ-select/global/default/images/champion-grid/bravery-champion-circle.png';

export const PriorityColumn: React.FC<PriorityColumnProps> = ({
  mode,
  title,
  enabled,
  priorityIds,
  onChangePriority,
  champions,
  specialEntry,
  specialDescription,
  emptyDescription,
}) => {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const itemCountRef = useRef(priorityIds.length);
  itemCountRef.current = priorityIds.length;

  const isBan = mode === 'ban';
  const accentColor = isBan ? '#e04f5f' : '#c89b3c';
  const accentBg = isBan
    ? 'rgba(224, 79, 95, 0.14)'
    : 'rgba(200, 155, 60, 0.16)';

  const championMap = useMemo(() => {
    const map = new Map<number, ChampionEntry>();
    if (specialEntry) {
      map.set(specialEntry.id, specialEntry);
    }
    for (const c of champions) {
      map.set(c.id, c);
    }
    return map;
  }, [champions, specialEntry]);

  const selectedSet = useMemo(() => new Set(priorityIds), [priorityIds]);

  const filteredCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const basePool = specialEntry ? [specialEntry, ...champions] : champions;
    const pool = basePool.filter((c) => !selectedSet.has(c.id));
    if (!q) return pool.slice(0, 24);
    return pool
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.key.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [champions, query, selectedSet, specialEntry]);

  const addEntry = (id: number) => {
    if (selectedSet.has(id)) return;
    onChangePriority([...priorityIds, id]);
    setQuery('');
    setDropdownOpen(false);
    searchInputRef.current?.blur();
  };

  const removeEntry = (id: number) => {
    onChangePriority(priorityIds.filter((item) => item !== id));
  };

  const moveEntry = (from: number, to: number) => {
    if (to < 0 || to >= priorityIds.length || from === to) return;
    const next = [...priorityIds];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChangePriority(next);
  };

  const computeDragPosition = useCallback(
    (base: DragState, clientY: number): DragState => {
      const listEl = listRef.current;
      const scrollDelta = listEl ? listEl.scrollTop - base.startScrollTop : 0;
      const rawOffset = clientY - base.startY + scrollDelta;
      const count = itemCountRef.current;
      const minOffset = -base.fromIndex * base.stride;
      const maxOffset = Math.max(0, count - 1 - base.fromIndex) * base.stride;
      const clampedOffset = Math.max(minOffset, Math.min(maxOffset, rawOffset));
      const targetIndex = Math.max(
        0,
        Math.min(
          count - 1,
          Math.round(base.fromIndex + clampedOffset / base.stride)
        )
      );

      return {
        ...base,
        lastClientY: clientY,
        offsetY: clampedOffset,
        currentIndex: targetIndex,
      };
    },
    []
  );

  // Smooth frame-rate-independent auto-scroll when dragging near top/bottom edge
  useEffect(() => {
    if (!drag) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const active = dragRef.current;
      const listEl = listRef.current;
      if (!active || !listEl) return;

      const dt = Math.min(40, now - lastTime) / 16.667;
      lastTime = now;

      const rect = listEl.getBoundingClientRect();
      const maxScroll = listEl.scrollHeight - listEl.clientHeight;

      if (maxScroll > 0) {
        let scrollStep = 0;
        const distFromBottom = rect.bottom - active.lastClientY;
        const distFromTop = active.lastClientY - rect.top;

        if (distFromBottom < AUTO_SCROLL_EDGE_PX && listEl.scrollTop < maxScroll) {
          const intensity = Math.max(
            0,
            Math.min(1.5, (AUTO_SCROLL_EDGE_PX - distFromBottom) / AUTO_SCROLL_EDGE_PX)
          );
          scrollStep = (2.2 + intensity * intensity * 7.5) * dt;
        } else if (distFromTop < AUTO_SCROLL_EDGE_PX && listEl.scrollTop > 0) {
          const intensity = Math.max(
            0,
            Math.min(1.5, (AUTO_SCROLL_EDGE_PX - distFromTop) / AUTO_SCROLL_EDGE_PX)
          );
          scrollStep = -(2.2 + intensity * intensity * 7.5) * dt;
        }

        if (scrollStep !== 0) {
          const prevScroll = listEl.scrollTop;
          listEl.scrollTop = Math.max(
            0,
            Math.min(maxScroll, prevScroll + scrollStep)
          );
          if (listEl.scrollTop !== prevScroll) {
            const updated = computeDragPosition(active, active.lastClientY);
            dragRef.current = updated;
            setDrag(updated);
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [Boolean(drag), computeDragPosition]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    index: number
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (priorityIds.length < 2) return;

    const currentEl = rowRefs.current[index];
    const nextEl = rowRefs.current[index + 1];
    const prevEl = rowRefs.current[index - 1];

    let stride = 54;
    if (currentEl && nextEl) {
      stride =
        nextEl.getBoundingClientRect().top -
        currentEl.getBoundingClientRect().top;
    } else if (currentEl && prevEl) {
      stride =
        currentEl.getBoundingClientRect().top -
        prevEl.getBoundingClientRect().top;
    } else if (currentEl) {
      stride = currentEl.getBoundingClientRect().height + 6;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const initial: DragState = {
      fromIndex: index,
      currentIndex: index,
      startY: e.clientY,
      startScrollTop: listRef.current?.scrollTop ?? 0,
      lastClientY: e.clientY,
      offsetY: 0,
      stride,
      pointerId: e.pointerId,
    };
    dragRef.current = initial;
    setDrag(initial);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    const updated = computeDragPosition(active, e.clientY);
    dragRef.current = updated;
    setDrag(updated);
  };

  const handleListScroll = () => {
    const active = dragRef.current;
    if (!active) return;
    const updated = computeDragPosition(active, active.lastClientY);
    dragRef.current = updated;
    setDrag(updated);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const { fromIndex, currentIndex } = active;
    dragRef.current = null;
    setDrag(null);
    if (fromIndex !== currentIndex) {
      moveEntry(fromIndex, currentIndex);
    }
  };

  const hasSpecial = specialEntry ? selectedSet.has(specialEntry.id) : true;

  return (
    <section className="flex flex-col min-h-0">
      {/* Column Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-[15px] font-semibold text-[#f0e6d2]">{title}</h2>
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
            enabled
              ? isBan
                ? 'bg-[#2c1a20] text-[#f28b97]'
                : 'bg-[#2a2417] text-[#e5be67]'
              : 'bg-[#23252a] text-[#8f949e]'
          }`}
        >
          {enabled ? 'Active' : 'Off'}
        </span>
      </div>

      {/* Search + Quick Arena Option */}
      <div className="space-y-2 mb-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8f949e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder={
              specialEntry
                ? `Search champion or ${specialEntry.name}...`
                : 'Search champion...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#1c1d21] border border-[#2e3037] text-[#f0e6d2] placeholder:text-[#8f949e] focus:outline-none focus:border-[#c89b3c] transition-colors"
          />

          {dropdownOpen && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-56 overflow-y-auto arena-scroll rounded-lg border border-[#373a42] bg-[#1c1d21] shadow-[0_12px_28px_rgba(0,0,0,0.5)] py-1">
              {filteredCandidates.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-[#8f949e]">
                  No matching champions available
                </div>
              ) : (
                filteredCandidates.map((champ) => (
                  <button
                    key={champ.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addEntry(champ.id);
                    }}
                    className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-[#27292f] transition-colors cursor-pointer"
                  >
                    <ChampionAvatar entry={champ} size="sm" />
                    <span className="text-sm text-[#f0e6d2] flex-1 truncate">
                      {champ.name}
                    </span>
                    <Plus className="w-3.5 h-3.5 text-[#8f949e]" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {specialEntry && specialEntry.special !== 'no-ban' && !hasSpecial && (
          <button
            type="button"
            onClick={() => addEntry(specialEntry.id)}
            className="w-full px-3 py-1.5 rounded-lg border border-dashed border-[#373a42] hover:border-[#c89b3c] bg-transparent hover:bg-[#1c1d21] text-xs text-[#c4c7cf] hover:text-[#f0e6d2] flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <img
                src={BRAVERY_ICON_URL}
                alt=""
                draggable={false}
                className="w-4 h-4 rounded-full object-cover shrink-0"
              />
              <span className="font-medium text-[#f0e6d2]">
                Add {specialEntry.name}
              </span>
              {specialDescription && (
                <span className="text-[#8f949e] truncate">
                  ({specialDescription})
                </span>
              )}
            </span>
            <Plus className="w-3.5 h-3.5 shrink-0 text-[#8f949e]" />
          </button>
        )}
      </div>

      {/* Priority List with Smooth Live Displacement & Edge Auto-Scroll */}
      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="flex-1 min-h-0 overflow-y-auto arena-scroll pr-1 py-0.5 space-y-1.5"
      >
        {priorityIds.length === 0 ? (
          <div className="h-full min-h-[160px] rounded-lg border border-dashed border-[#282a30] flex flex-col items-center justify-center text-center px-5">
            <p className="text-sm font-medium text-[#c4c7cf]">
              No {isBan ? 'bans' : 'picks'} added
            </p>
            <p className="text-xs text-[#8f949e] mt-1 max-w-[230px] leading-relaxed">
              {emptyDescription ??
                (isBan
                  ? 'Add champions in priority order, or add No Ban to skip banning.'
                  : specialEntry
                    ? `Add champions in priority order, or add ${specialEntry.name} as your fallback.`
                    : 'Add champions in priority order.')}
            </p>
          </div>
        ) : (
          priorityIds.map((id, index) => {
            const entry = championMap.get(id) ?? {
              id,
              name: `Champion #${id}`,
              key: String(id),
            };

            const isDragged = drag !== null && drag.fromIndex === index;
            let shiftY = 0;
            let displayRank = index + 1;

            if (drag) {
              if (isDragged) {
                displayRank = drag.currentIndex + 1;
              } else if (
                drag.currentIndex > drag.fromIndex &&
                index > drag.fromIndex &&
                index <= drag.currentIndex
              ) {
                shiftY = -drag.stride;
                displayRank = index;
              } else if (
                drag.currentIndex < drag.fromIndex &&
                index >= drag.currentIndex &&
                index < drag.fromIndex
              ) {
                shiftY = drag.stride;
                displayRank = index + 2;
              }
            }

            return (
              <div
                key={id}
                ref={(el) => {
                  rowRefs.current[index] = el;
                }}
                onPointerDown={(e) => handlePointerDown(e, index)}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                style={{
                  transform: isDragged
                    ? `translate3d(0, ${drag.offsetY}px, 0) scale(1.015)`
                    : `translate3d(0, ${shiftY}px, 0)`,
                  transition: isDragged
                    ? 'box-shadow 140ms ease, border-color 140ms ease'
                    : drag
                      ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'border-color 140ms ease, background-color 140ms ease',
                  zIndex: isDragged ? 20 : 1,
                }}
                className={`relative group flex items-center gap-2.5 px-2.5 py-2 rounded-lg border touch-none ${
                  isDragged
                    ? 'border-[#c89b3c] bg-[#25272d] shadow-[0_10px_24px_rgba(0,0,0,0.5)] cursor-grabbing'
                    : 'border-[#282a30] bg-[#1c1d21] hover:border-[#3a3d45] cursor-grab'
                }`}
              >
                <GripVertical
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDragged ? 'text-[#c89b3c]' : 'text-[#62666f]'
                  }`}
                />

                <span
                  className="w-5 h-5 rounded text-xs font-semibold tabular-nums flex items-center justify-center shrink-0 transition-colors duration-150"
                  style={{
                    backgroundColor:
                      displayRank === 1 ? accentBg : '#25272c',
                    color: displayRank === 1 ? accentColor : '#8f949e',
                  }}
                >
                  {displayRank}
                </span>

                <ChampionAvatar entry={entry} size="md" />

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#f0e6d2] truncate">
                    {entry.name}
                  </div>
                  {entry.special && (
                    <div className="text-xs text-[#8f949e] truncate">
                      {entry.special === 'no-ban'
                        ? 'Locks in None'
                        : 'Random Arena champion'}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveEntry(index, index - 1)}
                    aria-label={`Move ${entry.name} up`}
                    className="p-1 rounded hover:bg-[#2c2f36] text-[#8f949e] hover:text-[#f0e6d2] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === priorityIds.length - 1}
                    onClick={() => moveEntry(index, index + 1)}
                    aria-label={`Move ${entry.name} down`}
                    className="p-1 rounded hover:bg-[#2c2f36] text-[#8f949e] hover:text-[#f0e6d2] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeEntry(id)}
                    aria-label={`Remove ${entry.name}`}
                    className="p-1 rounded hover:bg-[#361d25] text-[#8f949e] hover:text-[#e04f5f] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

const ChampionAvatar: React.FC<{
  entry: ChampionEntry;
  size: 'sm' | 'md';
}> = ({ entry, size }) => {
  const [braveryImgFailed, setBraveryImgFailed] = useState(false);
  const dim = size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';

  if (entry.special === 'no-ban') {
    return (
      <div
        className={`${dim} rounded-md flex items-center justify-center shrink-0 bg-[#2a1720] border border-[#e04f5f]/40 text-[#e04f5f]`}
      >
        <Ban className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </div>
    );
  }

  if (entry.special === 'bravery') {
    if (!braveryImgFailed) {
      return (
        <img
          src={BRAVERY_ICON_URL}
          alt={entry.name}
          loading="lazy"
          draggable={false}
          onError={() => setBraveryImgFailed(true)}
          className={`${dim} rounded-md object-cover shrink-0 border border-[#c89b3c]/50 bg-[#1a1710] pointer-events-none`}
        />
      );
    }
    return (
      <div
        className={`${dim} rounded-md flex items-center justify-center shrink-0 bg-[#261f12] border border-[#c89b3c]/50 text-[#c89b3c]`}
      >
        <Dice5 className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </div>
    );
  }

  if (entry.imageUrl) {
    return (
      <img
        src={entry.imageUrl}
        alt={entry.name}
        loading="lazy"
        draggable={false}
        className={`${dim} rounded-md object-cover shrink-0 border border-[#373a42] bg-[#121315] pointer-events-none`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-md flex items-center justify-center shrink-0 bg-[#23252a] text-xs font-semibold text-[#c4c7cf]`}
    >
      {entry.name.slice(0, 2)}
    </div>
  );
};
