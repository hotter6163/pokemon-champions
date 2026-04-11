import {
  pgTable,
  serial,
  integer,
  varchar,
  text,
  real,
  uniqueIndex,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export const types = pgTable(
  "types",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 32 }).notNull(),
    nameJa: varchar("name_ja", { length: 32 }).notNull(),
  },
  (table) => [uniqueIndex("types_name_idx").on(table.name)]
);

export const typeEffectiveness = pgTable("type_effectiveness", {
  id: serial("id").primaryKey(),
  attackingTypeId: integer("attacking_type_id")
    .notNull()
    .references(() => types.id),
  defendingTypeId: integer("defending_type_id")
    .notNull()
    .references(() => types.id),
  multiplier: real("multiplier").notNull(),
});

export const pokemon = pgTable(
  "pokemon",
  {
    id: serial("id").primaryKey(),
    nationalDexNumber: integer("national_dex_number").notNull(),
    name: varchar("name", { length: 64 }).notNull(),
    nameJa: varchar("name_ja", { length: 64 }),
    form: varchar("form", { length: 64 }),
    type1: varchar("type1", { length: 32 }).notNull(),
    type2: varchar("type2", { length: 32 }),
    ability1: varchar("ability1", { length: 64 }),
    ability2: varchar("ability2", { length: 64 }),
    hiddenAbility: varchar("hidden_ability", { length: 64 }),
    hp: integer("hp").notNull(),
    attack: integer("attack").notNull(),
    defense: integer("defense").notNull(),
    spAttack: integer("sp_attack").notNull(),
    spDefense: integer("sp_defense").notNull(),
    speed: integer("speed").notNull(),
    height: real("height"),
    weight: real("weight"),
    basePokemonId: integer("base_pokemon_id").references((): any => pokemon.id),
  },
  (table) => [uniqueIndex("pokemon_name_form_idx").on(table.name, table.form)]
);

export const moves = pgTable(
  "moves",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 64 }).notNull(),
    nameJa: varchar("name_ja", { length: 64 }),
    type: varchar("type", { length: 32 }).notNull(),
    category: varchar("category", { length: 16 }).notNull(),
    power: integer("power"),
    accuracy: integer("accuracy"),
    pp: integer("pp"),
    effect: text("effect"),
  },
  (table) => [uniqueIndex("moves_name_idx").on(table.name)]
);

export const pokemonMoves = pgTable(
  "pokemon_moves",
  {
    id: serial("id").primaryKey(),
    pokemonId: integer("pokemon_id")
      .notNull()
      .references(() => pokemon.id),
    moveId: integer("move_id")
      .notNull()
      .references(() => moves.id),
    learnMethod: varchar("learn_method", { length: 32 }),
  },
  (table) => [
    uniqueIndex("pokemon_moves_unique_idx").on(table.pokemonId, table.moveId),
  ]
);

export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 64 }).notNull(),
    nameJa: varchar("name_ja", { length: 64 }),
    category: varchar("category", { length: 32 }).notNull(),
    effect: text("effect"),
    targetPokemonName: varchar("target_pokemon_name", { length: 64 }),
  },
  (table) => [uniqueIndex("items_name_idx").on(table.name)]
);

// Party management tables

export const parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const partyVersions = pgTable(
  "party_versions",
  {
    id: serial("id").primaryKey(),
    partyId: integer("party_id")
      .notNull()
      .references(() => parties.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    message: varchar("message", { length: 256 }),
    snapshot: jsonb("snapshot").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("party_version_idx").on(table.partyId, table.versionNumber),
  ]
);

export const damageCalculations = pgTable("damage_calculations", {
  id: serial("id").primaryKey(),
  attackerPokemonId: integer("attacker_pokemon_id")
    .notNull()
    .references(() => pokemon.id),
  defenderPokemonId: integer("defender_pokemon_id")
    .notNull()
    .references(() => pokemon.id),
  moveId: integer("move_id")
    .notNull()
    .references(() => moves.id),
  attackerItemId: integer("attacker_item_id").references(() => items.id),
  attackerAbility: varchar("attacker_ability", { length: 64 }),
  minDamage: integer("min_damage").notNull(),
  maxDamage: integer("max_damage").notNull(),
  defenderHp: integer("defender_hp").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
