// Type color mapping (hex values)
export const TYPE_COLORS: Record<string, string> = {
  Normal: "#A8A77A",
  Fire: "#EE8130",
  Water: "#6390F0",
  Grass: "#7AC74C",
  Electric: "#F7D02C",
  Ice: "#96D9D6",
  Fighting: "#C22E28",
  Poison: "#A33EA1",
  Ground: "#E2BF65",
  Flying: "#A98FF3",
  Psychic: "#F95587",
  Bug: "#A6B91A",
  Rock: "#B6A136",
  Ghost: "#735797",
  Dragon: "#6F35FC",
  Dark: "#705746",
  Steel: "#B7B7CE",
  Fairy: "#D685AD",
};

// English to Japanese type name mapping
export const TYPE_NAMES_JA: Record<string, string> = {
  Normal: "ノーマル",
  Fire: "ほのお",
  Water: "みず",
  Grass: "くさ",
  Electric: "でんき",
  Ice: "こおり",
  Fighting: "かくとう",
  Poison: "どく",
  Ground: "じめん",
  Flying: "ひこう",
  Psychic: "エスパー",
  Bug: "むし",
  Rock: "いわ",
  Ghost: "ゴースト",
  Dragon: "ドラゴン",
  Dark: "あく",
  Steel: "はがね",
  Fairy: "フェアリー",
};

// All type names in order
export const ALL_TYPES = Object.keys(TYPE_COLORS);

// Move category icons
export const CATEGORY_ICONS: Record<string, string> = {
  Physical: "💥",
  Special: "✨",
  Status: "📊",
};

// Stat labels in Japanese
export const STAT_LABELS: Record<string, string> = {
  hp: "HP",
  attack: "攻撃",
  defense: "防御",
  spAttack: "特攻",
  spDefense: "特防",
  speed: "素早",
};

// Nature definitions
export interface Nature {
  name: string;
  nameJa: string;
  up: string | null;
  down: string | null;
}

export const NATURES: Nature[] = [
  { name: "Hardy", nameJa: "がんばりや", up: null, down: null },
  { name: "Lonely", nameJa: "さみしがり", up: "attack", down: "defense" },
  { name: "Brave", nameJa: "ゆうかん", up: "attack", down: "speed" },
  { name: "Adamant", nameJa: "いじっぱり", up: "attack", down: "spAttack" },
  { name: "Naughty", nameJa: "やんちゃ", up: "attack", down: "spDefense" },
  { name: "Bold", nameJa: "ずぶとい", up: "defense", down: "attack" },
  { name: "Docile", nameJa: "すなお", up: null, down: null },
  { name: "Relaxed", nameJa: "のんき", up: "defense", down: "speed" },
  { name: "Impish", nameJa: "わんぱく", up: "defense", down: "spAttack" },
  { name: "Lax", nameJa: "のうてんき", up: "defense", down: "spDefense" },
  { name: "Timid", nameJa: "おくびょう", up: "speed", down: "attack" },
  { name: "Hasty", nameJa: "せっかち", up: "speed", down: "defense" },
  { name: "Serious", nameJa: "まじめ", up: null, down: null },
  { name: "Jolly", nameJa: "ようき", up: "speed", down: "spAttack" },
  { name: "Naive", nameJa: "むじゃき", up: "speed", down: "spDefense" },
  { name: "Modest", nameJa: "ひかえめ", up: "spAttack", down: "attack" },
  { name: "Mild", nameJa: "おっとり", up: "spAttack", down: "defense" },
  { name: "Quiet", nameJa: "れいせい", up: "spAttack", down: "speed" },
  { name: "Bashful", nameJa: "てれや", up: null, down: null },
  { name: "Rash", nameJa: "うっかりや", up: "spAttack", down: "spDefense" },
  { name: "Calm", nameJa: "おだやか", up: "spDefense", down: "attack" },
  { name: "Gentle", nameJa: "おとなしい", up: "spDefense", down: "defense" },
  { name: "Sassy", nameJa: "なまいき", up: "spDefense", down: "speed" },
  { name: "Careful", nameJa: "しんちょう", up: "spDefense", down: "spAttack" },
  { name: "Quirky", nameJa: "きまぐれ", up: null, down: null },
];

import type { EffortValues } from "./types";

export const DEFAULT_EVS: EffortValues = { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 };
export const MAX_TOTAL_EVS = 66;
export const MAX_SINGLE_EV = 32;
