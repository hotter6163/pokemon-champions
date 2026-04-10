import { NextResponse } from "next/server";
import { db } from "@/db";
import { pokemon } from "@/db/schema";
import { eq, ilike, isNull, or, and, asc } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search");
  const type = searchParams.get("type");
  const form = searchParams.get("form");

  const conditions: SQL[] = [];

  // Default: base forms only (form IS NULL), unless a specific form filter is provided
  if (form === "base" || !form) {
    conditions.push(isNull(pokemon.form));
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

  return NextResponse.json(results);
}
