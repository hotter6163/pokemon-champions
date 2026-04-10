import { NextResponse } from "next/server";
import { db } from "@/db";
import { items } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  const query = db
    .select({
      id: items.id,
      name: items.name,
      nameJa: items.nameJa,
      category: items.category,
      effect: items.effect,
      targetPokemonName: items.targetPokemonName,
    })
    .from(items);

  const results = category
    ? await query.where(eq(items.category, category))
    : await query;

  return NextResponse.json(results);
}
