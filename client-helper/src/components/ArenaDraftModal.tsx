import React, { useMemo, useState } from 'react';
import { ChevronRight, Dice5 } from 'lucide-react';
import {
  ArenaDraftOffer,
  ChampionEntry,
  SPECIAL_CHAMPIONS,
} from '../types';
import { playSound } from '../sound';

const BRAVERY_ICON_URL =
  'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-champ-select/global/default/images/champion-grid/bravery-champion-circle.png';

interface ArenaDraftModalProps {
  offer: ArenaDraftOffer;
  champions: ChampionEntry[];
  onSelect: (championId: number) => Promise<{ ok: boolean; error?: string }>;
}

function getLoadingArtUrl(key: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${key}_0.jpg`;
}

export const ArenaDraftModal: React.FC<ArenaDraftModalProps> = ({
  offer,
  champions,
  onSelect,
}) => {
  const [lockingId, setLockingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedArtIds, setFailedArtIds] = useState<Set<number>>(new Set());
  const [braveryIconFailed, setBraveryIconFailed] = useState(false);

  const champMap = useMemo(() => {
    const map = new Map<number, ChampionEntry>();
    for (const c of champions) {
      map.set(c.id, c);
    }
    return map;
  }, [champions]);

  const cards = useMemo(
    () =>
      offer.championIds.map((id) => {
        const entry = champMap.get(id);
        return {
          id,
          name: entry?.name ?? `Champion #${id}`,
          key: entry?.key ?? '',
          iconUrl: entry?.imageUrl ?? '',
        };
      }),
    [offer.championIds, champMap]
  );

  const handlePick = async (championId: number) => {
    if (lockingId !== null) return;
    setError(null);
    setLockingId(championId);
    try {
      const res = await onSelect(championId);
      if (!res.ok) {
        playSound('error');
        setError(res.error ?? 'Could not lock in champion.');
        setLockingId(null);
      } else {
        playSound('lock');
      }
    } catch {
      playSound('error');
      setError('Could not lock in champion.');
      setLockingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your Arena champion"
      className="fixed inset-0 z-50 bg-[#0d0e11]/95 backdrop-blur-md flex flex-col items-center justify-center px-6 py-8 select-none"
    >
      {/* Header */}
      <div className="text-center mb-6">
        <h2 className="font-display text-2xl font-bold tracking-wide text-[#f0e6d2]">
          Choose Your Champion
        </h2>
        <p className="text-xs text-[#8f949e] mt-1">
          Click a card to lock in immediately and minimize back to League.
        </p>
      </div>

      {/* 3 Champion Cards */}
      {cards.length > 0 ? (
        <div className="grid grid-cols-3 gap-5 max-w-[700px] w-full">
          {cards.map((card) => {
            const isLockingThis = lockingId === card.id;
            const useFallbackIcon = !card.key || failedArtIds.has(card.id);
            const artSrc = useFallbackIcon
              ? card.iconUrl
              : getLoadingArtUrl(card.key);

            return (
              <button
                key={card.id}
                type="button"
                disabled={lockingId !== null}
                onClick={() => void handlePick(card.id)}
                className={`group relative aspect-[3/5] rounded-xl overflow-hidden border bg-[#16171b] text-left transition-all duration-200 cursor-pointer disabled:cursor-wait focus:outline-none focus:ring-2 focus:ring-[#c89b3c] ${
                  isLockingThis
                    ? 'border-[#c89b3c] scale-[0.98] shadow-[0_0_28px_rgba(200,155,60,0.3)]'
                    : 'border-[#2d3038] hover:border-[#c89b3c] hover:-translate-y-1.5 hover:shadow-[0_16px_36px_rgba(200,155,60,0.22)]'
                }`}
              >
                {artSrc ? (
                  <img
                    src={artSrc}
                    alt={card.name}
                    draggable={false}
                    onError={() => {
                      if (!useFallbackIcon) {
                        setFailedArtIds((prev) => new Set(prev).add(card.id));
                      }
                    }}
                    className={`w-full h-full object-cover object-top transition-transform duration-300 ${
                      useFallbackIcon ? 'p-8 object-contain opacity-90' : 'group-hover:scale-105'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-3xl font-bold text-[#636770]">
                    {card.name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                {/* Bottom Gradient Vignette */}
                <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#0b0c0f] via-[#0b0c0f]/80 to-transparent pointer-events-none" />

                {/* Champion Name & Lock-In Prompt */}
                <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    {card.iconUrl && !useFallbackIcon && (
                      <img
                        src={card.iconUrl}
                        alt=""
                        draggable={false}
                        className="w-6 h-6 rounded-md border border-[#c89b3c]/50 object-cover shrink-0"
                      />
                    )}
                    <span className="font-display text-lg font-bold text-[#f0e6d2] truncate drop-shadow">
                      {card.name}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold tracking-wide uppercase text-[#c89b3c] opacity-80 group-hover:opacity-100 transition-opacity">
                    {isLockingThis ? 'Locking in...' : 'Click to Lock In'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="max-w-[520px] w-full rounded-xl border border-dashed border-[#32353d] bg-[#16171b] px-5 py-6 text-center text-xs text-[#9ea3ae]">
          All champions in your Arena list are currently banned or taken — use
          Bravery below.
        </div>
      )}

      {/* Bravery Fallback Option */}
      <button
        type="button"
        disabled={lockingId !== null}
        onClick={() => void handlePick(SPECIAL_CHAMPIONS.BRAVERY)}
        className={`group relative overflow-hidden mt-5 max-w-[700px] w-full px-4 py-3 rounded-xl border bg-gradient-to-r from-[#1a1813] via-[#17181d] to-[#1a1813] flex items-center justify-between gap-4 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-wait ${
          lockingId === SPECIAL_CHAMPIONS.BRAVERY
            ? 'border-[#c89b3c] shadow-[0_0_24px_rgba(200,155,60,0.28)]'
            : 'border-[#3a3322] hover:border-[#c89b3c] hover:shadow-[0_10px_28px_rgba(200,155,60,0.18)]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative w-11 h-11 rounded-full shrink-0 flex items-center justify-center bg-[#231e14] ring-1 ring-[#c89b3c]/50 group-hover:ring-[#e5be67] transition-all shadow-[0_0_16px_rgba(200,155,60,0.2)]">
            {!braveryIconFailed ? (
              <img
                src={BRAVERY_ICON_URL}
                alt="Bravery"
                draggable={false}
                onError={() => setBraveryIconFailed(true)}
                className="w-11 h-11 rounded-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            ) : (
              <Dice5 className="w-5 h-5 text-[#e5be67]" />
            )}
          </div>
          <div className="text-left min-w-0">
            <div className="font-display text-[15px] font-bold tracking-wide text-[#f0e6d2] group-hover:text-[#f7eedb]">
              {lockingId === SPECIAL_CHAMPIONS.BRAVERY
                ? 'Locking Bravery...'
                : 'Bravery'}
            </div>
            <p className="text-xs text-[#9ea3ae] truncate mt-0.5">
              None of these 3? Roll a random Arena champion with Bravery bonus.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 text-xs font-semibold text-[#e5be67] shrink-0">
          <span>Lock Bravery</span>
          <ChevronRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </div>
      </button>

      {error && (
        <div className="mt-4 max-w-[700px] w-full px-3.5 py-2 rounded-lg text-xs border border-[#e04f5f]/40 bg-[#2a1720] text-[#f5b4bc] text-center">
          {error}
        </div>
      )}
    </div>
  );
};
