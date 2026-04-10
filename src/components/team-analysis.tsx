"use client";

import { useEffect, useState } from "react";
import { TypeBadge } from "./type-badge";
import { StatBar } from "./stat-bar";
import { ALL_TYPES, STAT_LABELS } from "@/lib/constants";
import type { TeamSlotData } from "@/lib/types";

interface TeamAnalysisProps {
  team: TeamSlotData[];
}

interface TypeEffectivenessEntry {
  attackingType: { name: string; nameJa: string };
  defendingType: { name: string; nameJa: string };
  multiplier: number;
}

export function TeamAnalysis({ team }: TeamAnalysisProps) {
  const [effectiveness, setEffectiveness] = useState<TypeEffectivenessEntry[]>([]);

  // Fetch type effectiveness data
  useEffect(() => {
    fetch("/api/types/effectiveness")
      .then((res) => res.json())
      .then((data: TypeEffectivenessEntry[]) => setEffectiveness(data))
      .catch(() => {});
  }, []);

  const filledSlots = team.filter((s) => s.pokemon !== null);
  if (filledSlots.length === 0) return null;

  // Build effectiveness lookup: effectiveness[attackingType][defendingType] = multiplier
  const effMap: Record<string, Record<string, number>> = {};
  for (const e of effectiveness) {
    if (!effMap[e.attackingType.name]) effMap[e.attackingType.name] = {};
    effMap[e.attackingType.name][e.defendingType.name] = e.multiplier;
  }

  // Calculate team weakness/resistance for each attacking type
  function getTypeMatchup(attackingType: string): { weakCount: number; resistCount: number } {
    let weakCount = 0;
    let resistCount = 0;

    for (const slot of filledSlots) {
      const pokemon = slot.pokemon;
      if (!pokemon) continue;

      // Calculate combined multiplier for this pokemon
      let multiplier = 1;
      const attackMap = effMap[attackingType];
      if (attackMap) {
        const m1 = attackMap[pokemon.type1];
        if (m1 !== undefined) multiplier *= m1;
        if (pokemon.type2) {
          const m2 = attackMap[pokemon.type2];
          if (m2 !== undefined) multiplier *= m2;
        }
      }

      if (multiplier > 1) weakCount++;
      else if (multiplier < 1) resistCount++;
    }

    return { weakCount, resistCount };
  }

  // Average stats
  const avgStats = {
    hp: 0,
    attack: 0,
    defense: 0,
    spAttack: 0,
    spDefense: 0,
    speed: 0,
  };

  for (const slot of filledSlots) {
    const p = slot.pokemon;
    if (!p) continue;
    avgStats.hp += p.hp;
    avgStats.attack += p.attack;
    avgStats.defense += p.defense;
    avgStats.spAttack += p.spAttack;
    avgStats.spDefense += p.spDefense;
    avgStats.speed += p.speed;
  }

  const count = filledSlots.length;
  const statEntries: { key: string; value: number }[] = [
    { key: "hp", value: Math.round(avgStats.hp / count) },
    { key: "attack", value: Math.round(avgStats.attack / count) },
    { key: "defense", value: Math.round(avgStats.defense / count) },
    { key: "spAttack", value: Math.round(avgStats.spAttack / count) },
    { key: "spDefense", value: Math.round(avgStats.spDefense / count) },
    { key: "speed", value: Math.round(avgStats.speed / count) },
  ];

  return (
    <div className="space-y-6">
      {/* Type coverage analysis */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg">
        <h3 className="text-base font-bold text-slate-100 mb-4">タイプ相性</h3>
        <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-9 gap-2">
          {ALL_TYPES.map((type) => {
            const { weakCount, resistCount } = getTypeMatchup(type);
            return (
              <div key={type} className="flex flex-col items-center gap-1">
                <TypeBadge type={type} />
                <div className="flex gap-1 text-xs">
                  {weakCount > 0 && (
                    <span className="text-red-400 font-bold">-{weakCount}</span>
                  )}
                  {resistCount > 0 && (
                    <span className="text-blue-400 font-bold">+{resistCount}</span>
                  )}
                  {weakCount === 0 && resistCount === 0 && (
                    <span className="text-slate-500">0</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-slate-400">
          <span>
            <span className="text-red-400 font-bold">-N</span> = 弱点のメンバー数
          </span>
          <span>
            <span className="text-blue-400 font-bold">+N</span> = 耐性のメンバー数
          </span>
        </div>
      </div>

      {/* Average stats */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg">
        <h3 className="text-base font-bold text-slate-100 mb-4">種族値平均</h3>
        <div className="space-y-2 max-w-md">
          {statEntries.map(({ key, value }) => (
            <StatBar
              key={key}
              label={STAT_LABELS[key] ?? key}
              value={value}
              color="#6390F0"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
