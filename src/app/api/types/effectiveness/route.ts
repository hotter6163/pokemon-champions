import { NextResponse } from "next/server";
import { db } from "@/db";
import { typeEffectiveness, types } from "@/db/schema";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

export async function GET() {
  const attackingType = types;
  const defendingType = alias(types, "defending_type");

  const results = await db
    .select({
      attackingType: {
        name: attackingType.name,
        nameJa: attackingType.nameJa,
      },
      defendingType: {
        name: defendingType.name,
        nameJa: defendingType.nameJa,
      },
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

  return NextResponse.json(results);
}
