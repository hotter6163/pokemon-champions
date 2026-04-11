import { Hono } from "hono";
import { db } from "../db";
import {
  pokemon,
  moves,
  items,
  typeEffectiveness,
  types,
  damageCalculations,
} from "../db/schema";
import { eq, desc } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { calculateDamage } from "../lib/damage-calc";

export const damageRoutes = new Hono();

// Build type effectiveness map from DB
async function buildTypeEffectivenessMap(): Promise<
  Record<string, Record<string, number>>
> {
  const attackingType = types;
  const defendingType = alias(types, "defending_type");

  const rows = await db
    .select({
      attackingName: attackingType.name,
      defendingName: defendingType.name,
      multiplier: typeEffectiveness.multiplier,
    })
    .from(typeEffectiveness)
    .innerJoin(
      attackingType,
      eq(typeEffectiveness.attackingTypeId, attackingType.id)
    )
    .innerJoin(
      defendingType,
      eq(typeEffectiveness.defendingTypeId, defendingType.id)
    );

  const map: Record<string, Record<string, number>> = {};
  for (const row of rows) {
    if (!map[row.attackingName]) {
      map[row.attackingName] = {};
    }
    map[row.attackingName][row.defendingName] = row.multiplier;
  }
  return map;
}

interface CalculateBody {
  attackerPokemonId: number;
  defenderPokemonId: number;
  moveId: number;
  attackerItemId?: number;
  attackerAbility?: string;
}

// POST /calculate - Calculate damage
damageRoutes.post("/calculate", async (c) => {
  const body = await c.req.json<CalculateBody>();

  if (!body.attackerPokemonId || !body.defenderPokemonId || !body.moveId) {
    return c.json(
      { error: "attackerPokemonId, defenderPokemonId, and moveId are required" },
      400
    );
  }

  // Fetch attacker
  const [attacker] = await db
    .select()
    .from(pokemon)
    .where(eq(pokemon.id, body.attackerPokemonId))
    .limit(1);

  if (!attacker) {
    return c.json({ error: "Attacker pokemon not found" }, 404);
  }

  // Fetch defender
  const [defender] = await db
    .select()
    .from(pokemon)
    .where(eq(pokemon.id, body.defenderPokemonId))
    .limit(1);

  if (!defender) {
    return c.json({ error: "Defender pokemon not found" }, 404);
  }

  // Fetch move
  const [move] = await db
    .select()
    .from(moves)
    .where(eq(moves.id, body.moveId))
    .limit(1);

  if (!move) {
    return c.json({ error: "Move not found" }, 404);
  }

  if (!move.power || move.category === "Status") {
    return c.json({ error: "Cannot calculate damage for status moves" }, 400);
  }

  // Fetch item if provided
  let itemData: { name: string; nameJa: string | null } | null = null;
  if (body.attackerItemId) {
    const [item] = await db
      .select()
      .from(items)
      .where(eq(items.id, body.attackerItemId))
      .limit(1);

    if (item) {
      itemData = { name: item.name, nameJa: item.nameJa };
    }
  }

  // Build type effectiveness map
  const typeEffectivenessMap = await buildTypeEffectivenessMap();

  // Calculate damage
  const result = calculateDamage({
    attackerAttack: attacker.attack,
    attackerSpAttack: attacker.spAttack,
    attackerType1: attacker.type1,
    attackerType2: attacker.type2,
    defenderDefense: defender.defense,
    defenderSpDefense: defender.spDefense,
    defenderHp: defender.hp,
    defenderType1: defender.type1,
    defenderType2: defender.type2,
    movePower: move.power,
    moveType: move.type,
    moveCategory: move.category,
    itemName: itemData?.name ?? null,
    itemNameJa: itemData?.nameJa ?? null,
    abilityName: body.attackerAbility ?? null,
    typeEffectivenessMap,
  });

  // Save to damage_calculations table
  const [saved] = await db
    .insert(damageCalculations)
    .values({
      attackerPokemonId: body.attackerPokemonId,
      defenderPokemonId: body.defenderPokemonId,
      moveId: body.moveId,
      attackerItemId: body.attackerItemId ?? null,
      attackerAbility: body.attackerAbility ?? null,
      minDamage: result.minDamage,
      maxDamage: result.maxDamage,
      defenderHp: result.defenderHp,
      notes: JSON.stringify({
        modifiers: result.modifiers,
        breakdown: result.breakdown,
      }),
    })
    .returning();

  return c.json({
    id: saved.id,
    attacker: { id: attacker.id, name: attacker.name, nameJa: attacker.nameJa },
    defender: { id: defender.id, name: defender.name, nameJa: defender.nameJa },
    move: { id: move.id, name: move.name, nameJa: move.nameJa },
    ...result,
  });
});

// GET /history - List recent 50 calculations with pokemon/move names
damageRoutes.get("/history", async (c) => {
  const attackerPokemon = alias(pokemon, "attacker_pokemon");
  const defenderPokemon = alias(pokemon, "defender_pokemon");

  const results = await db
    .select({
      id: damageCalculations.id,
      attacker: {
        id: attackerPokemon.id,
        name: attackerPokemon.name,
        nameJa: attackerPokemon.nameJa,
      },
      defender: {
        id: defenderPokemon.id,
        name: defenderPokemon.name,
        nameJa: defenderPokemon.nameJa,
      },
      move: {
        id: moves.id,
        name: moves.name,
        nameJa: moves.nameJa,
      },
      minDamage: damageCalculations.minDamage,
      maxDamage: damageCalculations.maxDamage,
      defenderHp: damageCalculations.defenderHp,
      createdAt: damageCalculations.createdAt,
    })
    .from(damageCalculations)
    .innerJoin(
      attackerPokemon,
      eq(damageCalculations.attackerPokemonId, attackerPokemon.id)
    )
    .innerJoin(
      defenderPokemon,
      eq(damageCalculations.defenderPokemonId, defenderPokemon.id)
    )
    .innerJoin(moves, eq(damageCalculations.moveId, moves.id))
    .orderBy(desc(damageCalculations.createdAt))
    .limit(50);

  return c.json(results);
});
