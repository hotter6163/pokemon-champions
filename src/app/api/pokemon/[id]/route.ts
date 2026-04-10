import { NextResponse } from "next/server";
import { db } from "@/db";
import { pokemon, pokemonMoves, moves } from "@/db/schema";
import { eq, and, like } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseInt(idParam, 10);

  if (Number.isNaN(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  // Fetch the pokemon
  const [found] = await db
    .select()
    .from(pokemon)
    .where(eq(pokemon.id, id))
    .limit(1);

  if (!found) {
    return NextResponse.json({ error: "Pokemon not found" }, { status: 404 });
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

  // Lookup mega form: same nationalDexNumber, form starts with "Mega"
  const megaForms = await db
    .select()
    .from(pokemon)
    .where(
      and(
        eq(pokemon.nationalDexNumber, found.nationalDexNumber),
        like(pokemon.form, "Mega%")
      )
    )
    .limit(1);

  const megaForm = megaForms.length > 0 ? megaForms[0] : null;

  return NextResponse.json({
    ...found,
    moves: learnableMoves,
    abilities,
    megaForm,
  });
}
