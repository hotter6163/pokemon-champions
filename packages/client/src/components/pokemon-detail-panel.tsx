import { useState, useEffect, useCallback, useMemo } from "react";
import { TypeBadge } from "./type-badge";
import {
  STAT_LABELS,
  CATEGORY_ICONS,
  TYPE_NAMES_JA,
  NATURES,
  MAX_TOTAL_EVS,
  MAX_SINGLE_EV,
  DEFAULT_EVS,
} from "@pokemon-champions/shared";
import { calcHp, calcOtherStat, getNatureModifier } from "@pokemon-champions/shared";
import type { PokemonDetail, Pokemon, Item, TeamSlotData, EffortValues } from "@pokemon-champions/shared";
import type { Nature } from "@pokemon-champions/shared";
import { fetchPokemonDetail, fetchItems } from "@/lib/api";

interface PokemonDetailPanelProps {
  pokemonId: number | null;
  slot: TeamSlotData;
  onUpdate: (slot: TeamSlotData) => void;
  onClose: () => void;
}

// Stat keys in display order
const STAT_KEYS: (keyof EffortValues)[] = ["hp", "attack", "defense", "spAttack", "spDefense", "speed"];

// Get base stat value from pokemon data by key
function getBaseStat(pokemon: Pokemon, key: keyof EffortValues): number {
  return pokemon[key];
}

// Calculate actual stat value
function calcActualStat(
  key: keyof EffortValues,
  baseStat: number,
  ev: number,
  nature: Nature
): number {
  if (key === "hp") {
    return calcHp(baseStat, ev);
  }
  const modifier = getNatureModifier(nature, key);
  return calcOtherStat(baseStat, ev, modifier);
}

// Find nature by Japanese name
function findNatureByJa(nameJa: string): Nature {
  return NATURES.find((n) => n.nameJa === nameJa) ?? NATURES[12]; // default to まじめ
}

// Format nature display label
function formatNatureLabel(nature: Nature): string {
  if (!nature.up || !nature.down) {
    return nature.nameJa;
  }
  const upLabel = STAT_LABELS[nature.up] ?? nature.up;
  const downLabel = STAT_LABELS[nature.down] ?? nature.down;
  return `${nature.nameJa} (${upLabel}↑ ${downLabel}↓)`;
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
  const [megaEnabled, setMegaEnabled] = useState(false);

  // Current nature object
  const currentNature = useMemo(() => findNatureByJa(slot.nature), [slot.nature]);

  // Total EVs used
  const totalEvs = useMemo(() => {
    const evs = slot.evs;
    return evs.hp + evs.attack + evs.defense + evs.spAttack + evs.spDefense + evs.speed;
  }, [slot.evs]);

  const remainingEvs = MAX_TOTAL_EVS - totalEvs;

  // Fetch pokemon detail
  useEffect(() => {
    if (!pokemonId) return;

    setLoading(true);
    fetchPokemonDetail(pokemonId)
      .then((data) => {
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
    fetchItems().then((data) => setItems(data)).catch(() => {});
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

  const handleNatureChange = useCallback(
    (nameJa: string) => {
      onUpdate({ ...slot, nature: nameJa });
    },
    [slot, onUpdate]
  );

  const handleEvChange = useCallback(
    (statKey: keyof EffortValues, value: number) => {
      const clamped = Math.max(0, Math.min(MAX_SINGLE_EV, value));
      const otherEvTotal = totalEvs - slot.evs[statKey];
      const maxAllowed = Math.min(MAX_SINGLE_EV, MAX_TOTAL_EVS - otherEvTotal);
      const finalValue = Math.min(clamped, maxAllowed);
      onUpdate({
        ...slot,
        evs: { ...slot.evs, [statKey]: finalValue },
      });
    },
    [slot, totalEvs, onUpdate]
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

  // Available abilities
  const abilities: { name: string; isHidden: boolean }[] = [];
  if (detail?.ability1) abilities.push({ name: detail.ability1, isHidden: false });
  if (detail?.ability2) abilities.push({ name: detail.ability2, isHidden: false });
  if (detail?.hiddenAbility) abilities.push({ name: detail.hiddenAbility, isHidden: true });

  const itemGroups = groupedItems();
  const hasMega = detail?.megaForm != null;

  // Base stats total
  const totalBaseStats = detail
    ? detail.hp + detail.attack + detail.defense + detail.spAttack + detail.spDefense + detail.speed
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      {/* Backdrop click to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Modal container */}
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-y-auto custom-scrollbar mx-4">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-600 text-slate-300 flex items-center justify-center transition-colors"
          aria-label="閉じる"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
          </div>
        ) : detail ? (
          <>
            {/* Header: Pokemon image, name, types */}
            <div className="border-b border-slate-700 p-6 flex items-center gap-4">
              <img
                src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${detail.nationalDexNumber}.png`}
                alt={detail.nameJa ?? detail.name}
                width={96}
                height={96}
                className="pixelated"
              />
              <div>
                <h2 className="text-2xl font-bold text-slate-100">
                  {detail.nameJa ?? detail.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  No.{detail.nationalDexNumber} / {detail.name}
                </p>
                <div className="flex gap-1.5 mt-2">
                  <TypeBadge type={detail.type1} size="md" />
                  {detail.type2 && <TypeBadge type={detail.type2} size="md" />}
                </div>
              </div>
            </div>

            {/* Two-column layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-0 md:gap-0">
              {/* Left column: Nature, Mega, Stats */}
              <div className="p-6 space-y-5 border-r border-slate-700">
                {/* Nature selector */}
                <div>
                  <label className="text-sm font-bold text-slate-300 mb-2 block">性格</label>
                  <select
                    value={slot.nature}
                    onChange={(e) => handleNatureChange(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {NATURES.map((n) => (
                      <option key={n.name} value={n.nameJa}>
                        {formatNatureLabel(n)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Mega Evolution toggle */}
                {hasMega && (
                  <div className="bg-slate-900 rounded-lg p-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={megaEnabled}
                        onChange={(e) => setMegaEnabled(e.target.checked)}
                        className="w-4 h-4 text-purple-500 bg-slate-700 border-slate-600 rounded focus:ring-purple-500 focus:ring-offset-0"
                      />
                      <span className="text-sm font-bold text-purple-300">メガシンカ</span>
                    </label>
                  </div>
                )}

                {/* Stats table */}
                <div className="bg-slate-900 rounded-lg p-4">
                  <h4 className="text-sm font-bold text-slate-300 mb-3">
                    種族値 / 能力値
                    <span className="ml-2 text-xs font-normal text-slate-500">合計: {totalBaseStats}</span>
                  </h4>

                  {/* Table header */}
                  <div className="grid grid-cols-[auto_1fr_1fr_1fr] gap-x-3 gap-y-1 items-center text-xs text-slate-500 mb-2">
                    <div className="w-10"></div>
                    <div className="text-center">種族値</div>
                    <div className="text-center">努力値</div>
                    <div className="text-center">実数値</div>
                  </div>

                  {/* Stat rows */}
                  <div className="space-y-1.5">
                    {STAT_KEYS.map((key) => {
                      const baseStat = getBaseStat(detail, key);
                      const ev = slot.evs[key];
                      const actualStat = calcActualStat(key, baseStat, ev, currentNature);
                      const isUp = currentNature.up === key;
                      const isDown = currentNature.down === key;
                      const otherEvTotal = totalEvs - ev;
                      const maxAllowed = Math.min(MAX_SINGLE_EV, MAX_TOTAL_EVS - otherEvTotal);

                      return (
                        <div
                          key={key}
                          className="grid grid-cols-[auto_1fr_1fr_1fr] gap-x-3 items-center"
                        >
                          <div className="w-10 text-right">
                            <span
                              className={`text-xs font-medium ${
                                isUp ? "text-red-400" : isDown ? "text-blue-400" : "text-slate-400"
                              }`}
                            >
                              {isUp && "↑"}
                              {isDown && "↓"}
                              {STAT_LABELS[key] ?? key}
                            </span>
                          </div>
                          <div className="text-center text-sm text-slate-200 font-mono">
                            {baseStat}
                          </div>
                          <div className="flex justify-center">
                            <input
                              type="number"
                              min={0}
                              max={maxAllowed}
                              step={1}
                              value={ev}
                              onChange={(e) => handleEvChange(key, parseInt(e.target.value, 10) || 0)}
                              className="w-14 px-1.5 py-1 bg-slate-800 border border-slate-600 rounded text-sm text-slate-200 text-center focus:outline-none focus:ring-2 focus:ring-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="text-center">
                            <span
                              className={`text-sm font-bold font-mono ${
                                isUp ? "text-red-400" : isDown ? "text-blue-400" : "text-slate-100"
                              }`}
                            >
                              {actualStat}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Remaining EVs */}
                  <div className="mt-3 pt-2 border-t border-slate-700 text-right">
                    <span className="text-xs text-slate-400">残り: </span>
                    <span
                      className={`text-sm font-bold ${
                        remainingEvs === 0 ? "text-amber-400" : "text-slate-200"
                      }`}
                    >
                      {remainingEvs}
                    </span>
                    <span className="text-xs text-slate-400"> / {MAX_TOTAL_EVS}</span>
                  </div>
                </div>

                {/* Mega form stats comparison */}
                {megaEnabled && detail.megaForm && (
                  <div className="bg-slate-900 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-purple-300 mb-1">メガシンカ後</h4>
                    {/* Show mega type and ability differences */}
                    <div className="flex gap-1.5 mb-3">
                      <TypeBadge type={detail.megaForm.type1} size="md" />
                      {detail.megaForm.type2 && <TypeBadge type={detail.megaForm.type2} size="md" />}
                    </div>

                    {/* Mega stats table header */}
                    <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 items-center text-xs text-slate-500 mb-2">
                      <div className="w-10"></div>
                      <div className="text-center">種族値</div>
                      <div className="text-center">実数値</div>
                    </div>

                    {/* Mega stat rows */}
                    <div className="space-y-1.5">
                      {STAT_KEYS.map((key) => {
                        const megaBase = getBaseStat(detail.megaForm!, key);
                        const ev = slot.evs[key];
                        const megaActual = calcActualStat(key, megaBase, ev, currentNature);
                        const isUp = currentNature.up === key;
                        const isDown = currentNature.down === key;

                        return (
                          <div
                            key={key}
                            className="grid grid-cols-[auto_1fr_1fr] gap-x-3 items-center"
                          >
                            <div className="w-10 text-right">
                              <span
                                className={`text-xs font-medium ${
                                  isUp ? "text-red-400" : isDown ? "text-blue-400" : "text-slate-400"
                                }`}
                              >
                                {STAT_LABELS[key] ?? key}
                              </span>
                            </div>
                            <div className="text-center text-sm text-slate-200 font-mono">
                              {megaBase}
                            </div>
                            <div className="text-center">
                              <span
                                className={`text-sm font-bold font-mono ${
                                  isUp ? "text-red-400" : isDown ? "text-blue-400" : "text-slate-100"
                                }`}
                              >
                                {megaActual}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Right column: Ability, Moves, Item */}
              <div className="p-6 space-y-5">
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
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
