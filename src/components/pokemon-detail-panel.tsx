"use client";

import { useState, useEffect, useCallback } from "react";
import { TypeBadge } from "./type-badge";
import { StatBar } from "./stat-bar";
import { STAT_LABELS, CATEGORY_ICONS, TYPE_NAMES_JA } from "@/lib/constants";
import type { PokemonDetail, Move, Item, TeamSlotData } from "@/lib/types";

interface PokemonDetailPanelProps {
  pokemonId: number | null;
  slot: TeamSlotData;
  onUpdate: (slot: TeamSlotData) => void;
  onClose: () => void;
}

// Stat color by value
function getStatColor(value: number): string {
  if (value >= 150) return "#EE8130";
  if (value >= 100) return "#7AC74C";
  if (value >= 60) return "#F7D02C";
  return "#6390F0";
}

export function PokemonDetailPanel({
  pokemonId,
  slot,
  onUpdate,
  onClose,
}: PokemonDetailPanelProps) {
  const [detail, setDetail] = useState<PokemonDetail | null>(slot.pokemon);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch pokemon detail
  useEffect(() => {
    if (!pokemonId) return;

    setLoading(true);
    fetch(`/api/pokemon/${pokemonId}`)
      .then((res) => res.json())
      .then((data: PokemonDetail) => {
        setDetail(data);
        // Set default ability if not already set
        if (!slot.ability && data.ability1) {
          onUpdate({ ...slot, pokemon: data, ability: data.ability1 });
        } else {
          onUpdate({ ...slot, pokemon: data });
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pokemonId]);

  // Fetch items
  useEffect(() => {
    fetch("/api/items")
      .then((res) => res.json())
      .then((data: Item[]) => setItems(data))
      .catch(() => {});
  }, []);

  const handleAbilityChange = useCallback(
    (ability: string) => {
      onUpdate({ ...slot, ability });
    },
    [slot, onUpdate]
  );

  const handleMoveChange = useCallback(
    (index: number, moveId: string) => {
      if (!detail) return;
      const newMoves = [...slot.moves];
      if (moveId === "") {
        newMoves[index] = null;
      } else {
        const found = detail.moves.find((m) => m.id === parseInt(moveId, 10));
        newMoves[index] = found ?? null;
      }
      onUpdate({ ...slot, moves: newMoves });
    },
    [slot, detail, onUpdate]
  );

  const handleItemChange = useCallback(
    (itemId: string) => {
      if (itemId === "") {
        onUpdate({ ...slot, item: null });
      } else {
        const found = items.find((i) => i.id === parseInt(itemId, 10));
        onUpdate({ ...slot, item: found ?? null });
      }
    },
    [slot, items, onUpdate]
  );

  // Group items by category
  function groupedItems(): Record<string, Item[]> {
    const groups: Record<string, Item[]> = {};
    for (const item of items) {
      const cat = item.category;
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(item);
    }
    return groups;
  }

  if (!pokemonId) return null;

  const statEntries: { key: string; value: number }[] = detail
    ? [
        { key: "hp", value: detail.hp },
        { key: "attack", value: detail.attack },
        { key: "defense", value: detail.defense },
        { key: "spAttack", value: detail.spAttack },
        { key: "spDefense", value: detail.spDefense },
        { key: "speed", value: detail.speed },
      ]
    : [];

  const totalStats = detail
    ? detail.hp + detail.attack + detail.defense + detail.spAttack + detail.spDefense + detail.speed
    : 0;

  // Available abilities
  const abilities: { name: string; isHidden: boolean }[] = [];
  if (detail?.ability1) abilities.push({ name: detail.ability1, isHidden: false });
  if (detail?.ability2) abilities.push({ name: detail.ability2, isHidden: false });
  if (detail?.hiddenAbility) abilities.push({ name: detail.hiddenAbility, isHidden: true });

  const itemGroups = groupedItems();

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Panel */}
      <div className="w-full max-w-md bg-slate-800 border-l border-slate-700 overflow-y-auto custom-scrollbar animate-slide-in">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-slate-800 border-b border-slate-700 p-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-100">ポケモン詳細</h2>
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

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
          </div>
        ) : detail ? (
          <div className="p-4 space-y-6">
            {/* Pokemon info */}
            <div className="flex flex-col items-center">
              <img
                src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${detail.nationalDexNumber}.png`}
                alt={detail.nameJa ?? detail.name}
                width={120}
                height={120}
                className="pixelated"
              />
              <h3 className="text-xl font-bold text-slate-100 mt-1">
                {detail.nameJa ?? detail.name}
              </h3>
              <p className="text-xs text-slate-400">
                No.{detail.nationalDexNumber} / {detail.name}
              </p>
              <div className="flex gap-1.5 mt-2">
                <TypeBadge type={detail.type1} size="md" />
                {detail.type2 && <TypeBadge type={detail.type2} size="md" />}
              </div>
            </div>

            {/* Stats */}
            <div className="bg-slate-900 rounded-lg p-4">
              <h4 className="text-sm font-bold text-slate-300 mb-3">種族値</h4>
              <div className="space-y-2">
                {statEntries.map(({ key, value }) => (
                  <StatBar
                    key={key}
                    label={STAT_LABELS[key] ?? key}
                    value={value}
                    color={getStatColor(value)}
                  />
                ))}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-700 text-right">
                <span className="text-xs text-slate-400">合計: </span>
                <span className="text-sm font-bold text-slate-200">{totalStats}</span>
              </div>
            </div>

            {/* Ability selector */}
            <div className="bg-slate-900 rounded-lg p-4">
              <h4 className="text-sm font-bold text-slate-300 mb-3">特性</h4>
              <div className="space-y-2">
                {abilities.map((a) => (
                  <label
                    key={a.name}
                    className="flex items-center gap-2 cursor-pointer group"
                  >
                    <input
                      type="radio"
                      name="ability"
                      value={a.name}
                      checked={slot.ability === a.name}
                      onChange={() => handleAbilityChange(a.name)}
                      className="w-4 h-4 text-blue-500 bg-slate-700 border-slate-600 focus:ring-blue-500 focus:ring-offset-0"
                    />
                    <span className="text-sm text-slate-200 group-hover:text-white transition-colors">
                      {a.name}
                      {a.isHidden && (
                        <span className="ml-1 text-xs text-amber-400">(夢)</span>
                      )}
                    </span>
                  </label>
                ))}
                {abilities.length === 0 && (
                  <p className="text-xs text-slate-500">特性情報なし</p>
                )}
              </div>
            </div>

            {/* Move selector */}
            <div className="bg-slate-900 rounded-lg p-4">
              <h4 className="text-sm font-bold text-slate-300 mb-3">技</h4>
              <div className="space-y-2">
                {[0, 1, 2, 3].map((i) => {
                  const selectedMove = slot.moves[i];
                  return (
                    <div key={i}>
                      <label className="text-xs text-slate-500 mb-1 block">
                        技{i + 1}
                      </label>
                      <select
                        value={selectedMove?.id?.toString() ?? ""}
                        onChange={(e) => handleMoveChange(i, e.target.value)}
                        className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">-- 選択してください --</option>
                        {(detail.moves ?? []).map((m) => (
                          <option key={m.id} value={m.id.toString()}>
                            {m.nameJa ?? m.name}{" "}
                            ({TYPE_NAMES_JA[m.type] ?? m.type} /{" "}
                            {CATEGORY_ICONS[m.category] ?? ""}{m.category}
                            {m.power ? ` / 威力${m.power}` : ""})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Item selector */}
            <div className="bg-slate-900 rounded-lg p-4">
              <h4 className="text-sm font-bold text-slate-300 mb-3">持ち物</h4>
              <select
                value={slot.item?.id?.toString() ?? ""}
                onChange={(e) => handleItemChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- 選択してください --</option>
                {Object.entries(itemGroups).map(([category, categoryItems]) => (
                  <optgroup key={category} label={category}>
                    {categoryItems.map((item) => (
                      <option key={item.id} value={item.id.toString()}>
                        {item.nameJa ?? item.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {slot.item?.effect && (
                <p className="mt-2 text-xs text-slate-400">{slot.item.effect}</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
