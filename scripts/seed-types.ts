import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { types, typeEffectiveness } from "../packages/server/src/db/schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const TYPE_LIST: { name: string; nameJa: string }[] = [
  { name: "Normal", nameJa: "ノーマル" },
  { name: "Fire", nameJa: "ほのお" },
  { name: "Water", nameJa: "みず" },
  { name: "Electric", nameJa: "でんき" },
  { name: "Grass", nameJa: "くさ" },
  { name: "Ice", nameJa: "こおり" },
  { name: "Fighting", nameJa: "かくとう" },
  { name: "Poison", nameJa: "どく" },
  { name: "Ground", nameJa: "じめん" },
  { name: "Flying", nameJa: "ひこう" },
  { name: "Psychic", nameJa: "エスパー" },
  { name: "Bug", nameJa: "むし" },
  { name: "Rock", nameJa: "いわ" },
  { name: "Ghost", nameJa: "ゴースト" },
  { name: "Dragon", nameJa: "ドラゴン" },
  { name: "Dark", nameJa: "あく" },
  { name: "Steel", nameJa: "はがね" },
  { name: "Fairy", nameJa: "フェアリー" },
];

// Type effectiveness chart: attackingType -> defendingType -> multiplier
// Only non-1x entries are listed
const CHART: Record<string, Record<string, number>> = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: {
    Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5,
    Dragon: 0.5, Steel: 2,
  },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: {
    Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5,
  },
  Grass: {
    Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5,
    Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5,
  },
  Ice: {
    Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2,
    Dragon: 2, Steel: 0.5,
  },
  Fighting: {
    Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5,
    Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5,
  },
  Poison: {
    Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0,
    Fairy: 2,
  },
  Ground: {
    Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5,
    Rock: 2, Steel: 2,
  },
  Flying: {
    Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5,
  },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: {
    Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5,
    Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5,
  },
  Rock: {
    Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2,
    Steel: 0.5,
  },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: {
    Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5,
    Fairy: 2,
  },
  Fairy: {
    Fire: 0.5, Poison: 0.5, Fighting: 2, Dragon: 2, Dark: 2, Steel: 0.5,
  },
};

async function main() {
  console.log("Seeding types...");

  const inserted = await db
    .insert(types)
    .values(TYPE_LIST)
    .onConflictDoNothing()
    .returning();

  const allTypes = inserted.length > 0 ? inserted : [];
  const typeMap = new Map<string, number>();

  // Fetch all types to build map
  const rows = await db.select().from(types);
  for (const row of rows) {
    typeMap.set(row.name, row.id);
  }

  console.log(`Inserted ${rows.length} types. Seeding type effectiveness...`);

  const effectivenessRows: {
    attackingTypeId: number;
    defendingTypeId: number;
    multiplier: number;
  }[] = [];

  for (const atk of TYPE_LIST) {
    const atkId = typeMap.get(atk.name)!;
    for (const def of TYPE_LIST) {
      const defId = typeMap.get(def.name)!;
      const multiplier = CHART[atk.name]?.[def.name] ?? 1;
      effectivenessRows.push({
        attackingTypeId: atkId,
        defendingTypeId: defId,
        multiplier,
      });
    }
  }

  await db.insert(typeEffectiveness).values(effectivenessRows).onConflictDoNothing();

  console.log(
    `Inserted ${effectivenessRows.length} type effectiveness entries.`
  );
  console.log("Done!");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
