import { Hono } from "hono";
import { db } from "../db";
import { items } from "../db/schema";
import { eq } from "drizzle-orm";

export const itemRoutes = new Hono();

// GET / - List items with optional category filter
itemRoutes.get("/", async (c) => {
  const category = c.req.query("category");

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

  return c.json(results);
});
