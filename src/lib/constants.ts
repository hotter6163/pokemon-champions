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
