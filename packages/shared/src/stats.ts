import type { Nature } from "./constants";

// Pokemon Champions stat formulas (Level 50, IV always 31)

export function calcHp(baseStat: number, ev: number): number {
  return Math.floor((baseStat * 2 + 31 + ev * 2) * 50 / 100) + 60;
}

export function calcOtherStat(baseStat: number, ev: number, natureModifier: number): number {
  return Math.floor(Math.floor((baseStat * 2 + 31 + ev * 2) * 50 / 100 + 5) * natureModifier);
}

export function getNatureModifier(nature: Nature, statKey: string): number {
  if (nature.up === statKey) return 1.1;
  if (nature.down === statKey) return 0.9;
  return 1.0;
}
