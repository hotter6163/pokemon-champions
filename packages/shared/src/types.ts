export interface Pokemon {
  id: number;
  nationalDexNumber: number;
  name: string;
  nameJa: string | null;
  form: string | null;
  type1: string;
  type2: string | null;
  hp: number;
  attack: number;
  defense: number;
  spAttack: number;
  spDefense: number;
  speed: number;
}

export interface PokemonDetail extends Pokemon {
  ability1: string | null;
  ability2: string | null;
  hiddenAbility: string | null;
  height: number | null;
  weight: number | null;
  moves: Move[];
  megaForm: Pokemon | null;
  megaForms: Pokemon[];
}

export interface Move {
  id: number;
  name: string;
  nameJa: string | null;
  type: string;
  category: string;
  power: number | null;
  accuracy: number | null;
  pp: number | null;
}

export interface Item {
  id: number;
  name: string;
  nameJa: string | null;
  category: string;
  effect: string | null;
  targetPokemonName: string | null;
}

export interface EffortValues {
  hp: number;
  attack: number;
  defense: number;
  spAttack: number;
  spDefense: number;
  speed: number;
}

export interface TeamSlotData {
  pokemon: PokemonDetail | null;
  moves: (Move | null)[]; // 4 slots
  item: Item | null;
  ability: string | null;
  evs: EffortValues;
  nature: string; // Nature name in Japanese
}
