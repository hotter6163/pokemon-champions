import { Hono } from "hono";
import { db } from "../db";
import { typeEffectiveness, types } from "../db/schema";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

export const typeRoutes = new Hono();

// GET /effectiveness - Get full type effectiveness matrix
typeRoutes.get("/effectiveness", async (c) => {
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

  return c.json(results);
});
