import { useState, useCallback } from "react";
import { PokemonSelectModal } from "@/components/pokemon-select-modal";
import { TypeBadge } from "@/components/type-badge";
import { StatBar } from "@/components/stat-bar";
import { STAT_LABELS } from "@pokemon-champions/shared";
import type { Pokemon, PokemonDetail, Item } from "@pokemon-champions/shared";
import {
  fetchPokemonDetail,
  fetchItems,
  calculateDamage,
  fetchDamageHistory,
} from "@/lib/api";
import type { DamageResult, DamageHistoryEntry } from "@/lib/api";
import { useEffect } from "react";

type Side = "attacker" | "defender";

interface SideState {
  pokemon: Pokemon | null;
  detail: PokemonDetail | null;
  selectedMoveId: number | null;
  selectedItemId: number | null;
  selectedAbility: string | null;
}

function emptySide(): SideState {
  return {
    pokemon: null,
    detail: null,
    selectedMoveId: null,
    selectedItemId: null,
    selectedAbility: null,
  };
}

// Stat color by value
function getStatColor(value: number): string {
  if (value >= 150) return "#EE8130";
  if (value >= 100) return "#7AC74C";
  if (value >= 60) return "#F7D02C";
  return "#6390F0";
}

export function DamageCalcPage() {
  const [attacker, setAttacker] = useState<SideState>(emptySide);
  const [defender, setDefender] = useState<SideState>(emptySide);
  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<DamageResult | null>(null);
  const [history, setHistory] = useState<DamageHistoryEntry[]>([]);
  const [calculating, setCalculating] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [activeSide, setActiveSide] = useState<Side>("attacker");

  // Load items
  useEffect(() => {
    fetchItems().then(setItems).catch(() => {});
  }, []);

  // Load history
  useEffect(() => {
    fetchDamageHistory().then(setHistory).catch(() => {});
  }, []);

  // Fetch detail when pokemon selected
  const loadDetail = useCallback(
    async (pokemon: Pokemon, side: Side) => {
      try {
        const detail = await fetchPokemonDetail(pokemon.id);
        const state: SideState = {
          pokemon,
          detail,
          selectedMoveId: null,
          selectedItemId: null,
          selectedAbility: detail.ability1,
        };
        if (side === "attacker") setAttacker(state);
        else setDefender(state);
      } catch {
        // Error handling later
      }
    },
    []
  );

  const handleOpenModal = useCallback((side: Side) => {
    setActiveSide(side);
    setModalOpen(true);
  }, []);

  const handleSelect = useCallback(
    (pokemon: Pokemon) => {
      setModalOpen(false);
      loadDetail(pokemon, activeSide);
    },
    [activeSide, loadDetail]
  );

  const handleCalculate = useCallback(async () => {
    if (
      !attacker.detail ||
      !defender.detail ||
      attacker.selectedMoveId === null
    )
      return;

    setCalculating(true);
    try {
      const res = await calculateDamage({
        attackerId: attacker.detail.id,
        defenderId: defender.detail.id,
        moveId: attacker.selectedMoveId,
        attackerAbility: attacker.selectedAbility ?? undefined,
        defenderAbility: defender.selectedAbility ?? undefined,
        attackerItem: attacker.selectedItemId
          ? items.find((i) => i.id === attacker.selectedItemId)?.name
          : undefined,
        defenderItem: defender.selectedItemId
          ? items.find((i) => i.id === defender.selectedItemId)?.name
          : undefined,
      });
      setResult(res);
      // Reload history
      const hist = await fetchDamageHistory();
      setHistory(hist);
    } catch {
      // Error handling later
    } finally {
      setCalculating(false);
    }
  }, [attacker, defender, items]);

  function renderSide(side: Side, state: SideState, setState: React.Dispatch<React.SetStateAction<SideState>>) {
    const isAttacker = side === "attacker";
    const detail = state.detail;

    return (
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg space-y-4">
        <h3 className="text-base font-bold text-slate-100">
          {isAttacker ? "攻撃側" : "防御側"}
        </h3>

        {/* Pokemon select */}
        {detail ? (
          <div className="flex flex-col items-center gap-2">
            <img
              src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${detail.nationalDexNumber}.png`}
              alt={detail.nameJa ?? detail.name}
              width={96}
              height={96}
              className="pixelated"
            />
            <span className="text-sm font-bold text-slate-100">
              {detail.nameJa ?? detail.name}
            </span>
            <div className="flex gap-1">
              <TypeBadge type={detail.type1} />
              {detail.type2 && <TypeBadge type={detail.type2} />}
            </div>
            <button
              onClick={() => handleOpenModal(side)}
              className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
            >
              変更
            </button>
          </div>
        ) : (
          <button
            onClick={() => handleOpenModal(side)}
            className="w-full py-8 rounded-lg border-2 border-dashed border-slate-600 hover:border-slate-400 transition-colors text-slate-400 hover:text-slate-200"
          >
            ポケモンを選択
          </button>
        )}

        {/* Stats */}
        {detail && (
          <div className="space-y-1.5">
            {(["hp", "attack", "defense", "spAttack", "spDefense", "speed"] as const).map(
              (key) => (
                <StatBar
                  key={key}
                  label={STAT_LABELS[key] ?? key}
                  value={detail[key]}
                  color={getStatColor(detail[key])}
                  compact
                />
              )
            )}
          </div>
        )}

        {/* Ability selector */}
        {detail && (
          <div>
            <label className="text-xs text-slate-500 mb-1 block">特性</label>
            <select
              value={state.selectedAbility ?? ""}
              onChange={(e) =>
                setState((prev) => ({ ...prev, selectedAbility: e.target.value || null }))
              }
              className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- 選択なし --</option>
              {detail.ability1 && <option value={detail.ability1}>{detail.ability1}</option>}
              {detail.ability2 && <option value={detail.ability2}>{detail.ability2}</option>}
              {detail.hiddenAbility && (
                <option value={detail.hiddenAbility}>{detail.hiddenAbility} (夢)</option>
              )}
            </select>
          </div>
        )}

        {/* Move selector (attacker only) */}
        {isAttacker && detail && (
          <div>
            <label className="text-xs text-slate-500 mb-1 block">技</label>
            <select
              value={state.selectedMoveId?.toString() ?? ""}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  selectedMoveId: e.target.value ? parseInt(e.target.value, 10) : null,
                }))
              }
              className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- 技を選択 --</option>
              {(detail.moves ?? []).map((m) => (
                <option key={m.id} value={m.id.toString()}>
                  {m.nameJa ?? m.name}
                  {m.power ? ` (威力${m.power})` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Item selector */}
        {detail && (
          <div>
            <label className="text-xs text-slate-500 mb-1 block">持ち物</label>
            <select
              value={state.selectedItemId?.toString() ?? ""}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  selectedItemId: e.target.value ? parseInt(e.target.value, 10) : null,
                }))
              }
              className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- 持ち物なし --</option>
              {items.map((item) => (
                <option key={item.id} value={item.id.toString()}>
                  {item.nameJa ?? item.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-100">ダメージ計算</h2>

      {/* Two column layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderSide("attacker", attacker, setAttacker)}
        {renderSide("defender", defender, setDefender)}
      </div>

      {/* Calculate button */}
      <div className="flex justify-center">
        <button
          onClick={handleCalculate}
          disabled={
            calculating ||
            !attacker.detail ||
            !defender.detail ||
            attacker.selectedMoveId === null
          }
          className="px-8 py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-bold rounded-xl transition-colors shadow-lg"
        >
          {calculating ? "計算中..." : "計算する"}
        </button>
      </div>

      {/* Result */}
      {result && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
          <h3 className="text-base font-bold text-slate-100 mb-4">計算結果</h3>

          {/* Damage range bar */}
          <div className="mb-4">
            <div className="flex justify-between text-sm text-slate-300 mb-1">
              <span>ダメージ: {result.minDamage} ~ {result.maxDamage}</span>
              <span>{result.minPercent.toFixed(1)}% ~ {result.maxPercent.toFixed(1)}%</span>
            </div>
            <div className="h-4 bg-slate-700 rounded-full overflow-hidden relative">
              <div
                className="h-full bg-red-500/50 rounded-full absolute left-0 top-0"
                style={{ width: `${Math.min(result.maxPercent, 100)}%` }}
              />
              <div
                className="h-full bg-red-500 rounded-full absolute left-0 top-0"
                style={{ width: `${Math.min(result.minPercent, 100)}%` }}
              />
            </div>
            {result.maxPercent >= 100 && (
              <p className="text-sm text-red-400 font-bold mt-1">確定1発!</p>
            )}
          </div>

          {/* Modifier breakdown */}
          {result.modifiers.length > 0 && (
            <div>
              <h4 className="text-sm text-slate-400 mb-2">補正内訳</h4>
              <div className="space-y-1">
                {result.modifiers.map((mod, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span className="text-slate-300">{mod.name}</span>
                    <span className="text-slate-400">x{mod.value.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg">
          <h3 className="text-base font-bold text-slate-100 mb-3">計算履歴</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="bg-slate-900 rounded-lg p-3 border border-slate-700 text-xs"
              >
                <div className="flex justify-between text-slate-300">
                  <span>
                    #{entry.input.attackerId} &rarr; #{entry.input.defenderId}
                  </span>
                  <span>
                    {entry.result.minPercent.toFixed(1)}% ~ {entry.result.maxPercent.toFixed(1)}%
                  </span>
                </div>
                <span className="text-slate-500">
                  {new Date(entry.createdAt).toLocaleString("ja-JP")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pokemon select modal */}
      <PokemonSelectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSelect={handleSelect}
      />
    </div>
  );
}
