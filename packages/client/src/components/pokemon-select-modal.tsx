import { useState, useEffect, useCallback, useRef } from "react";
import { TypeBadge } from "./type-badge";
import { ALL_TYPES } from "@pokemon-champions/shared";
import type { Pokemon } from "@pokemon-champions/shared";
import { fetchPokemonList } from "@/lib/api";

interface PokemonSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (pokemon: Pokemon) => void;
}

export function PokemonSelectModal({
  isOpen,
  onClose,
  onSelect,
}: PokemonSelectModalProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [pokemonList, setPokemonList] = useState<Pokemon[]>([]);
  const [loading, setLoading] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Fetch pokemon when search or type filter changes
  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const params: { search?: string; type?: string } = {};
    if (search) params.search = search;
    if (typeFilter) params.type = typeFilter;

    setLoading(true);
    fetchPokemonList(params)
      .then((data) => {
        if (!controller.signal.aborted) {
          setPokemonList(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [isOpen, search, typeFilter]);

  // Focus search input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === overlayRef.current) onClose();
    },
    [onClose]
  );

  const toggleType = useCallback(
    (type: string) => {
      setTypeFilter((prev) => (prev === type ? null : type));
    },
    []
  );

  // Compute total base stats
  function totalStats(p: Pokemon): number {
    return p.hp + p.attack + p.defense + p.spAttack + p.spDefense + p.speed;
  }

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm overflow-y-auto p-4 pt-8"
    >
      <div className="w-full max-w-4xl bg-slate-800 rounded-xl border border-slate-700 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-700">
          <h2 className="text-lg font-bold text-slate-100">ポケモンを選択</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-600 text-slate-300 flex items-center justify-center transition-colors"
            aria-label="閉じる"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-slate-700">
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ポケモンを検索..."
            className="w-full px-4 py-2.5 bg-slate-900 border border-slate-600 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Type filters */}
        <div className="p-4 border-b border-slate-700">
          <div className="flex flex-wrap gap-1.5">
            {ALL_TYPES.map((type) => (
              <TypeBadge
                key={type}
                type={type}
                onClick={() => toggleType(type)}
                active={typeFilter === null || typeFilter === type}
                size="sm"
              />
            ))}
          </div>
        </div>

        {/* Pokemon grid */}
        <div className="p-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
            </div>
          ) : pokemonList.length === 0 ? (
            <p className="text-center text-slate-400 py-12">
              ポケモンが見つかりません
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {pokemonList.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onSelect(p)}
                  className="flex flex-col items-center gap-1 p-3 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <img
                    src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.nationalDexNumber}.png`}
                    alt={p.nameJa ?? p.name}
                    width={64}
                    height={64}
                    className="pixelated"
                    loading="lazy"
                  />
                  <span className="text-sm font-medium text-slate-100 truncate w-full text-center">
                    {p.nameJa ?? p.name}
                  </span>
                  <div className="flex gap-1">
                    <TypeBadge type={p.type1} />
                    {p.type2 && <TypeBadge type={p.type2} />}
                  </div>
                  <span className="text-xs text-slate-400">
                    合計 {totalStats(p)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
