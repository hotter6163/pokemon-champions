import * as cheerio from "cheerio";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { items } from "../packages/server/src/db/schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const ITEMS_URL = "https://www.serebii.net/pokemonchampions/items.shtml";

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      Accept: "text/html",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return res.text();
}

interface ParsedItem {
  name: string;
  category: string;
  effect: string | null;
  targetPokemonName: string | null;
}

function categorizeItem(name: string, effect: string): string {
  const lowerName = name.toLowerCase();
  const lowerEffect = effect.toLowerCase();

  if (lowerName.includes("ite") && lowerEffect.includes("mega evolve")) {
    return "mega_stone";
  }
  if (lowerName.includes("berry") || lowerEffect.includes("berry")) {
    return "berry";
  }
  return "held_item";
}

function extractMegaTarget(effect: string): string | null {
  // "Abomasnow holding this stone will be able to Mega Evolve"
  const match = effect.match(/^(\w[\w\s.-]+?)\s+holding/i);
  return match ? match[1].trim() : null;
}

function parseItemsPage(html: string): ParsedItem[] {
  const $ = cheerio.load(html);
  const parsed: ParsedItem[] = [];
  const seen = new Set<string>();

  $("table.dextable").each((_, table) => {
    $(table)
      .find("tr")
      .each((_, row) => {
        const cells = $(row).find("td");
        if (cells.length < 2) return;

        // Look for item name and effect
        let itemName = "";
        let effect = "";

        cells.each((j, cell) => {
          const text = $(cell).text().trim();
          const link = $(cell).find("a");

          if (j === 0 || (j === 1 && !itemName)) {
            // First meaningful text cell is likely the name
            if (link.length > 0) {
              itemName = link.first().text().trim();
            } else if (text.length > 0 && text.length < 50) {
              itemName = text;
            }
          }

          // Effect is usually a longer text
          if (text.length > 20 && text.length > effect.length) {
            effect = text;
          }
        });

        if (!itemName || seen.has(itemName)) return;
        // Skip non-battle items
        if (
          itemName.includes("Ticket") ||
          itemName.includes("Coupon") ||
          itemName.includes("Affinity")
        ) {
          return;
        }

        seen.add(itemName);
        const category = categorizeItem(itemName, effect);
        const targetPokemon =
          category === "mega_stone" ? extractMegaTarget(effect) : null;

        parsed.push({
          name: itemName,
          category,
          effect: effect || null,
          targetPokemonName: targetPokemon,
        });
      });
  });

  return parsed;
}

async function main() {
  console.log("Fetching items from Serebii...");
  const html = await fetchHtml(ITEMS_URL);
  const parsedItems = parseItemsPage(html);

  console.log(`Found ${parsedItems.length} items. Inserting...`);

  for (const item of parsedItems) {
    await db
      .insert(items)
      .values({
        name: item.name,
        category: item.category,
        effect: item.effect,
        targetPokemonName: item.targetPokemonName,
      })
      .onConflictDoNothing();

    console.log(`  ✓ ${item.name} [${item.category}]`);
  }

  console.log("Done!");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
