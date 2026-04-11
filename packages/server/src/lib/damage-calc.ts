// Pokemon damage calculation based on Gen V+ formula
// base = ((2 * level / 5 + 2) * power * A / D) / 50 + 2
// Level is fixed at 50 for competitive play

export interface DamageCalcInput {
  attackerAttack: number;
  attackerSpAttack: number;
  attackerType1: string;
  attackerType2: string | null;
  defenderDefense: number;
  defenderSpDefense: number;
  defenderHp: number;
  defenderType1: string;
  defenderType2: string | null;
  movePower: number;
  moveType: string;
  moveCategory: string; // "Physical" | "Special"
  itemName: string | null;
  itemNameJa: string | null;
  abilityName: string | null;
  typeEffectivenessMap: Record<string, Record<string, number>>;
}

export interface DamageCalcResult {
  minDamage: number;
  maxDamage: number;
  defenderHp: number;
  modifiers: string[];
  breakdown: {
    basePower: number;
    attackStat: number;
    defenseStat: number;
    stab: number;
    typeEffectiveness: number;
    itemModifier: number;
    minRoll: number;
    maxRoll: number;
  };
}

// Item name matching (supports both English and Japanese names)
function getItemModifier(
  itemName: string | null,
  itemNameJa: string | null,
  moveCategory: string,
  moveType: string
): { modifier: number; statMultiplier: { attack: number; spAttack: number }; label: string | null } {
  const result = { modifier: 1.0, statMultiplier: { attack: 1.0, spAttack: 1.0 }, label: null as string | null };

  if (!itemName && !itemNameJa) return result;

  const names = [itemName?.toLowerCase(), itemNameJa].filter(Boolean);

  // Choice Band: x1.5 to Physical attack stat
  if (names.some((n) => n === "choice band" || n === "こだわりハチマキ")) {
    result.statMultiplier.attack = 1.5;
    result.label = "Choice Band (x1.5 Atk)";
    return result;
  }

  // Choice Specs: x1.5 to Special attack stat
  if (names.some((n) => n === "choice specs" || n === "こだわりメガネ")) {
    result.statMultiplier.spAttack = 1.5;
    result.label = "Choice Specs (x1.5 SpA)";
    return result;
  }

  // Life Orb: x1.3 to damage
  if (names.some((n) => n === "life orb" || n === "いのちのたま")) {
    result.modifier = 1.3;
    result.label = "Life Orb (x1.3)";
    return result;
  }

  // Type-boosting items: x1.2 when move type matches
  const typeBoostItems: Record<string, string> = {
    // English name -> type
    "charcoal": "Fire",
    "mystic water": "Water",
    "miracle seed": "Grass",
    "magnet": "Electric",
    "never-melt ice": "Ice",
    "black belt": "Fighting",
    "poison barb": "Poison",
    "soft sand": "Ground",
    "sharp beak": "Flying",
    "twisted spoon": "Psychic",
    "silver powder": "Bug",
    "hard stone": "Rock",
    "spell tag": "Ghost",
    "dragon fang": "Dragon",
    "black glasses": "Dark",
    "metal coat": "Steel",
    // Japanese name -> type
    "もくたん": "Fire",
    "しんぴのしずく": "Water",
    "きせきのタネ": "Grass",
    "じしゃく": "Electric",
    "とけないこおり": "Ice",
    "くろおび": "Fighting",
    "どくバリ": "Poison",
    "やわらかいすな": "Ground",
    "するどいくちばし": "Flying",
    "まがったスプーン": "Psychic",
    "ぎんのこな": "Bug",
    "かたいいし": "Rock",
    "のろいのおふだ": "Ghost",
    "りゅうのキバ": "Dragon",
    "くろいメガネ": "Dark",
    "メタルコート": "Steel",
  };

  for (const name of names) {
    if (!name) continue;
    const boostedType = typeBoostItems[name.toLowerCase()] ?? typeBoostItems[name];
    if (boostedType && boostedType === moveType) {
      result.modifier = 1.2;
      result.label = `Type boost item (x1.2 ${moveType})`;
      return result;
    }
  }

  return result;
}

function getTypeEffectiveness(
  moveType: string,
  defenderType1: string,
  defenderType2: string | null,
  effectivenessMap: Record<string, Record<string, number>>
): number {
  let multiplier = 1.0;

  const moveTypeMap = effectivenessMap[moveType];
  if (!moveTypeMap) return multiplier;

  const eff1 = moveTypeMap[defenderType1];
  if (eff1 !== undefined) {
    multiplier *= eff1;
  }

  if (defenderType2) {
    const eff2 = moveTypeMap[defenderType2];
    if (eff2 !== undefined) {
      multiplier *= eff2;
    }
  }

  return multiplier;
}

export function calculateDamage(input: DamageCalcInput): DamageCalcResult {
  const {
    attackerAttack,
    attackerSpAttack,
    attackerType1,
    attackerType2,
    defenderDefense,
    defenderSpDefense,
    defenderHp,
    defenderType1,
    defenderType2,
    movePower,
    moveType,
    moveCategory,
    itemName,
    itemNameJa,
    typeEffectivenessMap,
  } = input;

  const modifiers: string[] = [];

  // Item modifier
  const itemResult = getItemModifier(itemName, itemNameJa, moveCategory, moveType);
  if (itemResult.label) {
    modifiers.push(itemResult.label);
  }

  // Determine attack and defense stats based on move category
  const isPhysical = moveCategory === "Physical";
  let attackStat = isPhysical ? attackerAttack : attackerSpAttack;
  const defenseStat = isPhysical ? defenderDefense : defenderSpDefense;

  // Apply stat multipliers from items (Choice Band/Specs)
  if (isPhysical) {
    attackStat = Math.floor(attackStat * itemResult.statMultiplier.attack);
  } else {
    attackStat = Math.floor(attackStat * itemResult.statMultiplier.spAttack);
  }

  // STAB (Same Type Attack Bonus)
  const hasStab = moveType === attackerType1 || moveType === attackerType2;
  const stabModifier = hasStab ? 1.5 : 1.0;
  if (hasStab) {
    modifiers.push("STAB (x1.5)");
  }

  // Type effectiveness
  const typeEffectiveness = getTypeEffectiveness(
    moveType,
    defenderType1,
    defenderType2,
    typeEffectivenessMap
  );
  if (typeEffectiveness !== 1.0) {
    modifiers.push(`Type effectiveness (x${typeEffectiveness})`);
  }

  // Base damage calculation: ((2 * 50 / 5 + 2) * power * A / D) / 50 + 2
  const base = Math.floor(
    (Math.floor((Math.floor(2 * 50 / 5 + 2) * movePower * attackStat) / defenseStat)) / 50 + 2
  );

  // Apply modifiers to base for each random roll (0.85 to 1.00)
  const damageValues: number[] = [];
  for (let roll = 85; roll <= 100; roll++) {
    let damage = Math.floor(base * roll / 100);
    damage = Math.floor(damage * stabModifier);
    damage = Math.floor(damage * typeEffectiveness);
    damage = Math.floor(damage * itemResult.modifier);
    // Minimum 1 damage
    damage = Math.max(1, damage);
    damageValues.push(damage);
  }

  const minDamage = Math.min(...damageValues);
  const maxDamage = Math.max(...damageValues);

  return {
    minDamage,
    maxDamage,
    defenderHp,
    modifiers,
    breakdown: {
      basePower: movePower,
      attackStat,
      defenseStat,
      stab: stabModifier,
      typeEffectiveness,
      itemModifier: itemResult.modifier,
      minRoll: minDamage,
      maxRoll: maxDamage,
    },
  };
}
