import { TypeBadge } from "./type-badge";
import { StatBar } from "./stat-bar";
import { STAT_LABELS } from "@pokemon-champions/shared";
import type { TeamSlotData } from "@pokemon-champions/shared";

interface TeamSlotProps {
  slot: TeamSlotData;
  onClick: () => void;
  onRemove: () => void;
  index: number;
}

export function TeamSlot({ slot, onClick, onRemove, index }: TeamSlotProps) {
  const { pokemon } = slot;

  if (!pokemon) {
    return (
      <button
        onClick={onClick}
        className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-600 bg-slate-800/50 p-4 min-h-[200px] hover:border-slate-400 hover:bg-slate-800 transition-all duration-200 cursor-pointer group"
      >
        <div className="w-12 h-12 rounded-full bg-slate-700 flex items-center justify-center group-hover:bg-slate-600 transition-colors">
          <svg
            className="w-6 h-6 text-slate-400 group-hover:text-slate-200 transition-colors"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
        </div>
        <span className="text-sm text-slate-400 group-hover:text-slate-200 transition-colors">
          ポケモンを追加
        </span>
        <span className="text-xs text-slate-500">スロット {index + 1}</span>
      </button>
    );
  }

  const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemon.nationalDexNumber}.png`;

  const statEntries: { key: string; value: number }[] = [
    { key: "hp", value: pokemon.hp },
    { key: "attack", value: pokemon.attack },
    { key: "defense", value: pokemon.defense },
    { key: "spAttack", value: pokemon.spAttack },
    { key: "spDefense", value: pokemon.spDefense },
    { key: "speed", value: pokemon.speed },
  ];

  // Color for stat bars based on stat value
  function getStatColor(value: number): string {
    if (value >= 150) return "#EE8130";
    if (value >= 100) return "#7AC74C";
    if (value >= 60) return "#F7D02C";
    return "#6390F0";
  }

  return (
    <div
      className="relative rounded-xl border border-slate-700 bg-slate-800 p-3 hover:scale-105 transition-transform duration-200 cursor-pointer shadow-lg group"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick();
      }}
    >
      {/* Remove button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-700 hover:bg-red-600 text-slate-400 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all z-10 text-xs"
        aria-label={`${pokemon.nameJa ?? pokemon.name}を削除`}
      >
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Sprite */}
      <div className="flex justify-center mb-1">
        <img
          src={spriteUrl}
          alt={pokemon.nameJa ?? pokemon.name}
          width={80}
          height={80}
          className="pixelated"
          loading="lazy"
        />
      </div>

      {/* Name */}
      <p className="text-center text-sm font-bold text-slate-100 truncate">
        {pokemon.nameJa ?? pokemon.name}
      </p>

      {/* Types */}
      <div className="flex justify-center gap-1 mt-1">
        <TypeBadge type={pokemon.type1} />
        {pokemon.type2 && <TypeBadge type={pokemon.type2} />}
      </div>

      {/* Mini stat bars */}
      <div className="mt-2 space-y-0.5">
        {statEntries.map(({ key, value }) => (
          <StatBar
            key={key}
            label={STAT_LABELS[key] ?? key}
            value={value}
            color={getStatColor(value)}
            compact
          />
        ))}
      </div>
    </div>
  );
}
