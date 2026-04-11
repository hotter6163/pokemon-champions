import { Hono } from "hono";
import { db } from "../db";
import { pokemon, pokemonMoves, moves } from "../db/schema";
import { eq, ilike, isNull, isNotNull, not, or, and, asc, like } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

export const pokemonRoutes = new Hono();

// GET / - List pokemon with optional filters
pokemonRoutes.get("/", async (c) => {
  const search = c.req.query("search");
  const type = c.req.query("type");
  const form = c.req.query("form");

  const conditions: SQL[] = [];

  // Default: base forms + regional forms (exclude Mega), unless a specific form filter is provided
  if (form === "base" || !form) {
    const baseOrRegional = or(
      isNull(pokemon.form),
      and(isNotNull(pokemon.form), not(like(pokemon.form, "Mega%")))
    );
    if (baseOrRegional) {
      conditions.push(baseOrRegional);
    }
  }

  if (search) {
    const searchCondition = or(
      ilike(pokemon.name, `%${search}%`),
      ilike(pokemon.nameJa, `%${search}%`)
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (type) {
    const typeCondition = or(
      eq(pokemon.type1, type),
      eq(pokemon.type2, type)
    );
    if (typeCondition) {
      conditions.push(typeCondition);
    }
  }

  const results = await db
    .select({
      id: pokemon.id,
      nationalDexNumber: pokemon.nationalDexNumber,
      name: pokemon.name,
      nameJa: pokemon.nameJa,
      form: pokemon.form,
      type1: pokemon.type1,
      type2: pokemon.type2,
      hp: pokemon.hp,
      attack: pokemon.attack,
      defense: pokemon.defense,
      spAttack: pokemon.spAttack,
      spDefense: pokemon.spDefense,
      speed: pokemon.speed,
    })
    .from(pokemon)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(pokemon.nationalDexNumber));

  return c.json(results);
});

// GET /:id - Get pokemon detail with moves and mega form
pokemonRoutes.get("/:id", async (c) => {
  const idParam = c.req.param("id");
  const id = parseInt(idParam, 10);

  if (Number.isNaN(id)) {
    return c.json({ error: "Invalid ID" }, 400);
  }

  // Fetch the pokemon
  const [found] = await db
    .select()
    .from(pokemon)
    .where(eq(pokemon.id, id))
    .limit(1);

  if (!found) {
    return c.json({ error: "Pokemon not found" }, 404);
  }

  // Fetch learnable moves via pokemonMoves join
  const learnableMoves = await db
    .select({
      id: moves.id,
      name: moves.name,
      nameJa: moves.nameJa,
      type: moves.type,
      category: moves.category,
      power: moves.power,
      accuracy: moves.accuracy,
      pp: moves.pp,
    })
    .from(pokemonMoves)
    .innerJoin(moves, eq(pokemonMoves.moveId, moves.id))
    .where(eq(pokemonMoves.pokemonId, id));

  // Build abilities list
  const abilities: { name: string; isHidden: boolean }[] = [];
  if (found.ability1) {
    abilities.push({ name: found.ability1, isHidden: false });
  }
  if (found.ability2) {
    abilities.push({ name: found.ability2, isHidden: false });
  }
  if (found.hiddenAbility) {
    abilities.push({ name: found.hiddenAbility, isHidden: true });
  }

  // Lookup all mega forms: same nationalDexNumber, form starts with "Mega"
  const megaForms = await db
    .select()
    .from(pokemon)
    .where(
      and(
        eq(pokemon.nationalDexNumber, found.nationalDexNumber),
        like(pokemon.form, "Mega%")
      )
    );

  // Keep backwards compatibility: megaForm is the first mega form (or null)
  const megaForm = megaForms.length > 0 ? megaForms[0] : null;

  return c.json({
    ...found,
    moves: learnableMoves,
    abilities,
    megaForm,
    megaForms,
  });
});
