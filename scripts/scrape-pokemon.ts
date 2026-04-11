import * as cheerio from "cheerio";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pokemon, moves, pokemonMoves } from "../packages/server/src/db/schema";
import { eq, and } from "drizzle-orm";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const BASE_URL = "https://www.serebii.net";
const LIST_URL = `${BASE_URL}/pokemonchampions/pokemon.shtml`;
const DELAY_MS = 1500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      Accept: "text/html",
    },
  });
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.text();
}

// ---------- List page ----------

interface PokemonListEntry {
  slug: string;
  url: string;
}

async function fetchPokemonList(): Promise<PokemonListEntry[]> {
  console.log("Fetching Pokemon list...");
  const html = await fetchHtml(LIST_URL);
  const $ = cheerio.load(html);
  const entries: PokemonListEntry[] = [];
  const seen = new Set<string>();

  $('a[href*="/pokedex-champions/"]').each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;

    // Match /pokedex-champions/slugname/ but not /pokedex-champions/ alone or type pages
    const match = href.match(/\/pokedex-champions\/([a-z0-9._-]+)\/?$/i);
    if (!match) return;

    const slug = match[1];
    // Skip type pages like grass.shtml, poison.shtml
    if (slug.includes(".shtml")) return;
    if (seen.has(slug)) return;
    seen.add(slug);

    const fullUrl = `${BASE_URL}/pokedex-champions/${slug}/`;
    entries.push({ slug, url: fullUrl });
  });

  console.log(`Found ${entries.length} unique Pokemon detail pages.`);
  return entries;
}

// ---------- Detail page parsing ----------

interface ParsedPokemonData {
  nationalDexNumber: number;
  name: string;
  nameJa: string | null;
  form: string | null;
  type1: string;
  type2: string | null;
  ability1: string | null;
  ability2: string | null;
  hiddenAbility: string | null;
  hp: number;
  attack: number;
  defense: number;
  spAttack: number;
  spDefense: number;
  speed: number;
  height: number | null;
  weight: number | null;
}

interface ParsedMove {
  name: string;
  type: string;
  category: string; // Physical / Special / Status
  power: number | null;
  accuracy: number | null;
  pp: number | null;
  effect: string | null;
}

interface ParsedPage {
  base: ParsedPokemonData;
  mega: ParsedPokemonData[];
  moves: ParsedMove[];
}

function extractTypesFromCell(
  $: cheerio.CheerioAPI,
  cell: cheerio.Cheerio<any>
): [string, string | null] {
  const typeNames: string[] = [];
  cell.find('img[src*="/type/"]').each((_, img) => {
    const alt = $(img).attr("alt") ?? "";
    // alt is like "Grass-type"
    const m = alt.match(/^(\w+)-type/i);
    if (m) typeNames.push(capitalize(m[1]));
  });
  if (typeNames.length === 0) {
    // fallback: parse src
    cell.find('img[src*="/type/"]').each((_, img) => {
      const src = $(img).attr("src") ?? "";
      const m = src.match(/\/type\/(\w+)\.gif/i);
      if (m) typeNames.push(capitalize(m[1]));
    });
  }
  return [typeNames[0] ?? "Normal", typeNames[1] ?? null];
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function parseNum(text: string): number | null {
  const cleaned = text.replace(/[^0-9.-]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function parseBaseStats(
  $: cheerio.CheerioAPI,
  startFrom?: cheerio.Cheerio<any>
): number[] {
  const stats: number[] = [];
  const tables = startFrom
    ? startFrom.find("table.dextable").add(startFrom.nextAll("table.dextable"))
    : $("table.dextable");

  tables.each((_, table) => {
    if (stats.length >= 6) return;
    $(table)
      .find("td")
      .each((_, td) => {
        const text = $(td).text().trim();
        if (text.startsWith("Base Stats - Total:")) {
          // The next 6 sibling tds contain stats
          let sibling = $(td);
          for (let j = 0; j < 6; j++) {
            sibling = sibling.next("td");
            const val = parseInt(sibling.text().trim(), 10);
            if (!isNaN(val) && val >= 0 && val <= 255) {
              stats.push(val);
            }
          }
        }
      });
  });

  return stats;
}

function parsePokemonSection(
  $: cheerio.CheerioAPI,
  html: string,
  sectionStart: number,
  sectionEnd: number
): Omit<ParsedPokemonData, "nationalDexNumber"> & {
  nationalDexNumber?: number;
} {
  // We parse specific line ranges by extracting the substring
  const lines = html.split("\n");
  const sectionHtml = lines.slice(sectionStart - 1, sectionEnd).join("\n");
  const $s = cheerio.load(sectionHtml);

  // Name
  let name = "";
  $s("td.fooinfo").each((_, td) => {
    const text = $s(td).text().trim();
    if (!name && text.length > 0 && text.length < 50 && !text.includes(":")) {
      name = text;
    }
  });

  // Japanese name
  let nameJa: string | null = null;
  $s("td.fooinfo table tr").each((_, tr) => {
    const cells = $s(tr).find("td");
    if (cells.length >= 2 && $s(cells[0]).text().includes("Japan")) {
      const jaText = $s(cells[1]).text().trim();
      // Extract katakana/hiragana from the text
      const jaMatch = jaText.match(/[\u3000-\u303F\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\uFF00-\uFFEF]+/);
      nameJa = jaMatch ? jaMatch[0] : null;
    }
  });

  // Dex number
  let dexNumber: number | undefined;
  $s("td.fooinfo").each((_, td) => {
    const text = $s(td).text();
    const m = text.match(/#(\d+)/);
    if (m) dexNumber = parseInt(m[1], 10);
  });

  // Types
  let type1 = "Normal";
  let type2: string | null = null;
  $s('td.cen img[src*="/type/"]').each((_, img) => {
    const alt = $s(img).attr("alt") ?? "";
    const src = $s(img).attr("src") ?? "";
    const m = alt.match(/^(\w+)-type/i) ?? src.match(/\/type\/(\w+)\.gif/i);
    if (m) {
      const typeName = capitalize(m[1]);
      if (!type1 || type1 === "Normal") type1 = typeName;
      else if (!type2 && typeName !== type1) type2 = typeName;
    }
  });

  // Abilities
  const abilities: string[] = [];
  $s('a[href*="/abilitydex/"] b').each((_, el) => {
    const text = $s(el).text().trim();
    if (text && !abilities.includes(text)) abilities.push(text);
  });

  // Height and weight
  let height: number | null = null;
  let weight: number | null = null;
  $s("td.fooinfo").each((_, td) => {
    const text = $s(td).text();
    const hm = text.match(/([\d.]+)\s*m/);
    const wm = text.match(/([\d.]+)\s*kg/);
    if (hm && !height) height = parseFloat(hm[1]);
    if (wm && !weight) weight = parseFloat(wm[1]);
  });

  // Stats
  const stats: number[] = [];
  $s("td.fooinfo").each((_, td) => {
    const text = $s(td).text().trim();
    if (text.startsWith("Base Stats - Total:")) {
      let sibling = $s(td);
      for (let j = 0; j < 6; j++) {
        sibling = sibling.next("td");
        const val = parseInt(sibling.text().trim(), 10);
        if (!isNaN(val) && val >= 0 && val <= 255) {
          stats.push(val);
        }
      }
    }
  });

  return {
    nationalDexNumber: dexNumber,
    name: name.trim(),
    nameJa,
    form: null,
    type1,
    type2,
    ability1: abilities[0] ?? null,
    ability2: abilities[1] ?? null,
    hiddenAbility: null,
    hp: stats[0] ?? 0,
    attack: stats[1] ?? 0,
    defense: stats[2] ?? 0,
    spAttack: stats[3] ?? 0,
    spDefense: stats[4] ?? 0,
    speed: stats[5] ?? 0,
    height,
    weight,
  };
}

function parsePage(html: string): ParsedPage {
  const $ = cheerio.load(html);

  // --- Base Pokemon info ---
  // Name from first fooinfo cell
  let baseName = "";
  let nameJa: string | null = null;
  let dexNumber = 0;

  let baseType1 = "Normal";
  let baseType2: string | null = null;

  // Find the first name cell (after "Name" header)
  const tables = $("table.dextable");
  tables.each((_, table) => {
    const headerRow = $(table).find("tr").first();
    if (
      headerRow.find("td.fooevo").text().includes("Name") &&
      !baseName
    ) {
      const infoRow = headerRow.next("tr");
      const cells = infoRow.find("td.fooinfo");

      // First cell = name
      baseName = $(cells[0]).text().trim();

      // Second cell has Japanese name
      if (cells[1]) {
        const jaText = $(cells[1]).text();
        const jaMatch = jaText.match(
          /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/
        );
        nameJa = jaMatch ? jaMatch[0] : null;
      }

      // Third cell has dex number
      if (cells[2]) {
        const dexMatch = $(cells[2]).text().match(/#(\d+)/);
        if (dexMatch) dexNumber = parseInt(dexMatch[1], 10);
      }

      // Types from the row
      const [t1, t2] = extractTypesFromCell($, infoRow);
      baseType1 = t1;
      baseType2 = t2;
    }
  });

  // Re-extract types more carefully from the first info section
  // Handle pages with regional forms: type cell may have sub-table with "Normal" / "Alolan" rows
  let typesExtracted = false;
  $("table.dextable").each((_, table) => {
    if (typesExtracted) return;
    const headerText = $(table).find("tr").first().find("td.fooevo").text();
    if (!headerText.includes("Name") || !headerText.includes("Type")) return;

    typesExtracted = true;

    // Find the type cell (td.cen in the info row)
    const infoRow = $(table).find("tr").eq(1);
    const typeCell = infoRow.find("td.cen");
    if (typeCell.length === 0) return;

    // Check if there's a sub-table with "Normal" label (regional form pages)
    const subRows = typeCell.find("tr");
    let targetEl: cheerio.Cheerio<any> = typeCell;

    if (subRows.length > 1) {
      subRows.each((_, sr) => {
        const label = $(sr).find("td").first().text().trim();
        if (label === "Normal") {
          targetEl = $(sr);
        }
      });
    }

    const foundTypes: string[] = [];
    targetEl.find('img[src*="/type/"][src$=".gif"]').each((_, img) => {
      const alt = $(img).attr("alt") ?? "";
      const m = alt.match(/^(\w+)-type/i);
      if (m) foundTypes.push(capitalize(m[1]));
    });
    if (foundTypes[0]) baseType1 = foundTypes[0];
    baseType2 = foundTypes[1] ?? null;
  });

  // Abilities
  const baseAbilities: string[] = [];
  // Find the first Abilities section only (not mega's)
  let foundFirstAbilities = false;
  $("table.dextable").each((_, table) => {
    if (foundFirstAbilities) return;
    const text = $(table).text();
    if (text.includes("Abilities:")) {
      foundFirstAbilities = true;
      $(table)
        .find('a[href*="/abilitydex/"] b')
        .each((_, el) => {
          const name = $(el).text().trim();
          if (name && !baseAbilities.includes(name)) baseAbilities.push(name);
        });
    }
  });

  // Height and weight
  let height: number | null = null;
  let weight: number | null = null;
  $("table.dextable").each((_, table) => {
    const text = $(table).text();
    if (text.includes("Height") && text.includes("Weight")) {
      $(table)
        .find("td.fooinfo")
        .each((_, td) => {
          const t = $(td).text();
          const hm = t.match(/([\d.]+)\s*m/);
          const wm = t.match(/([\d.]+)\s*kg/);
          if (hm && !height) height = parseFloat(hm[1]);
          if (wm && !weight) weight = parseFloat(wm[1]);
        });
    }
  });

  // Base stats - first occurrence
  const baseStats: number[] = [];
  $("td.fooinfo").each((_, td) => {
    if (baseStats.length >= 6) return;
    const text = $(td).text().trim();
    if (text.startsWith("Base Stats - Total:")) {
      let sibling = $(td);
      for (let j = 0; j < 6; j++) {
        sibling = sibling.next("td");
        const val = parseInt(sibling.text().trim(), 10);
        if (!isNaN(val) && val >= 0 && val <= 255) {
          baseStats.push(val);
        }
      }
    }
  });

  // --- Moves ---
  const parsedMoves: ParsedMove[] = [];
  const seenMoves = new Set<string>();

  // Moves are in table.dextable with header "Standard Moves"
  $("table.dextable").each((_, table) => {
    const headerText = $(table).find("h3").text();
    if (!headerText.includes("Moves")) return;

    const rows = $(table).find("tr");
    for (let i = 0; i < rows.length; i++) {
      const row = $(rows[i]);
      const moveLink = row.find('a[href*="/attackdex-champions/"]');
      if (moveLink.length === 0) continue;

      const moveName = moveLink.first().text().trim();
      if (!moveName || seenMoves.has(moveName)) continue;
      seenMoves.add(moveName);

      // Type from type image (gif)
      let moveType = "Normal";
      row.find('img[src*="/type/"][alt*="-type"]').each((_, img) => {
        const alt = $(img).attr("alt") ?? "";
        const m = alt.match(/^.+?\s*-\s*(\w+)-type/i);
        if (m) moveType = capitalize(m[1]);
      });

      // Category from category image (png)
      let category = "Status";
      row.find("img").each((_, img) => {
        const alt = $(img).attr("alt") ?? "";
        if (alt.includes("Physical")) category = "Physical";
        else if (alt.includes("Special") && !alt.includes("-type"))
          category = "Special";
        else if (alt.includes("Other")) category = "Status";
      });

      // Power, Accuracy, PP from td.cen cells
      const cenCells = row.find("td.cen");
      const numValues: (number | null)[] = [];
      cenCells.each((_, td) => {
        const text = $(td).text().trim();
        // Skip type/category image cells
        if ($(td).find("img").length > 0) return;
        if (text === "--" || text === "—") numValues.push(null);
        else {
          const n = parseInt(text, 10);
          numValues.push(isNaN(n) ? null : n);
        }
      });

      // Effect from the next row (colspan cell)
      let effect: string | null = null;
      if (i + 1 < rows.length) {
        const nextRow = $(rows[i + 1]);
        const effectCell = nextRow.find('td.fooinfo[colspan="6"]');
        if (effectCell.length > 0) {
          effect = effectCell.text().trim();
        }
      }

      parsedMoves.push({
        name: moveName,
        type: moveType,
        category,
        power: numValues[0] ?? null,
        accuracy: numValues[1] ?? null,
        pp: numValues[2] ?? null,
        effect,
      });
    }
  });

  // --- Mega forms ---
  const megaForms: ParsedPokemonData[] = [];

  $("table.dextable").each((_, table) => {
    const h3 = $(table).find("h3");
    if (h3.length === 0) return;
    const h3Text = h3.text().trim();
    if (!h3Text.includes("Mega")) return;

    // This is a mega header, the subsequent tables have the data
    // Find the next dextable with Name/Type info
    let megaName = h3Text;
    let megaType1 = baseType1;
    let megaType2 = baseType2;
    let megaAbility: string | null = null;
    let megaNameJa: string | null = null;

    // Look through following siblings for type and ability info
    const nextTables = $(table).nextAll("table.dextable");
    let megaTypesFound = false;
    nextTables.each((j, nextTable) => {
      if (j > 3) return; // Only look at nearby tables
      const text = $(nextTable).text();

      // Types - find from the Name/Type info table
      if (!megaTypesFound && text.includes("Type") && text.includes("Name")) {
        const megaFoundTypes: string[] = [];
        $(nextTable)
          .find('img[src*="/type/"][src$=".gif"]')
          .each((_, img) => {
            const alt = $(img).attr("alt") ?? "";
            const src = $(img).attr("src") ?? "";
            // Try alt first, fallback to src
            const m =
              alt.match(/^(\w+)-type/i) ??
              src.match(/\/type\/(\w+)\.gif/i);
            if (m) megaFoundTypes.push(capitalize(m[1]));
          });
        if (megaFoundTypes.length > 0) {
          megaType1 = megaFoundTypes[0];
          megaType2 = megaFoundTypes[1] ?? null;
          megaTypesFound = true;
        }
      }

      // Japanese name
      if (text.includes("Japan")) {
        $(nextTable)
          .find("tr")
          .each((_, tr) => {
            const cells = $(tr).find("td");
            if ($( cells[0]).text().includes("Japan") && cells[1]) {
              const jaText = $(cells[1]).text();
              const jaMatch = jaText.match(
                /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u30E1\u30AC]+/
              );
              megaNameJa = jaMatch ? jaMatch[0] : null;
            }
          });
      }

      // Abilities
      if (text.includes("Abilities:")) {
        $(nextTable)
          .find('a[href*="/abilitydex/"] b')
          .each((_, el) => {
            megaAbility = $(el).text().trim();
          });
      }
    });

    // Mega stats - find the second Base Stats occurrence
    const megaStats: number[] = [];
    nextTables.each((_, nextTable) => {
      if (megaStats.length >= 6) return;
      $(nextTable)
        .find("td.fooinfo")
        .each((__, td) => {
          if (megaStats.length >= 6) return;
          const text = $(td).text().trim();
          if (text.startsWith("Base Stats - Total:")) {
            let sibling = $(td);
            for (let k = 0; k < 6; k++) {
              sibling = sibling.next("td");
              const val = parseInt(sibling.text().trim(), 10);
              if (!isNaN(val) && val >= 0 && val <= 255) {
                megaStats.push(val);
              }
            }
          }
        });
    });

    // Determine form name
    let form = "Mega";
    if (megaName.includes(" X")) form = "Mega X";
    else if (megaName.includes(" Y")) form = "Mega Y";

    if (megaStats.length >= 6) {
      megaForms.push({
        nationalDexNumber: dexNumber,
        name: baseName,
        nameJa: megaNameJa,
        form,
        type1: megaType1,
        type2: megaType2,
        ability1: megaAbility,
        ability2: null,
        hiddenAbility: null,
        hp: megaStats[0],
        attack: megaStats[1],
        defense: megaStats[2],
        spAttack: megaStats[3],
        spDefense: megaStats[4],
        speed: megaStats[5],
        height: null,
        weight: null,
      });
    }
  });

  return {
    base: {
      nationalDexNumber: dexNumber,
      name: baseName,
      nameJa,
      form: null,
      type1: baseType1,
      type2: baseType2,
      ability1: baseAbilities[0] ?? null,
      ability2: baseAbilities[1] ?? null,
      hiddenAbility: null,
      hp: baseStats[0] ?? 0,
      attack: baseStats[1] ?? 0,
      defense: baseStats[2] ?? 0,
      spAttack: baseStats[3] ?? 0,
      spDefense: baseStats[4] ?? 0,
      speed: baseStats[5] ?? 0,
      height,
      weight,
    },
    mega: megaForms,
    moves: parsedMoves,
  };
}

// ---------- DB operations ----------

async function upsertMove(move: ParsedMove): Promise<number> {
  const [existing] = await db
    .select()
    .from(moves)
    .where(eq(moves.name, move.name))
    .limit(1);

  if (existing) return existing.id;

  const [inserted] = await db
    .insert(moves)
    .values({
      name: move.name,
      type: move.type,
      category: move.category,
      power: move.power,
      accuracy: move.accuracy,
      pp: move.pp,
      effect: move.effect,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted) return inserted.id;

  const [found] = await db
    .select()
    .from(moves)
    .where(eq(moves.name, move.name))
    .limit(1);
  return found.id;
}

async function upsertPokemon(
  data: ParsedPokemonData,
  basePokemonId?: number
): Promise<number> {
  const [existing] = await db
    .select()
    .from(pokemon)
    .where(
      and(
        eq(pokemon.name, data.name),
        data.form ? eq(pokemon.form, data.form) : undefined
      )
    )
    .limit(1);

  if (existing && existing.form === data.form) return existing.id;

  const [inserted] = await db
    .insert(pokemon)
    .values({
      nationalDexNumber: data.nationalDexNumber,
      name: data.name,
      nameJa: data.nameJa,
      form: data.form,
      type1: data.type1,
      type2: data.type2,
      ability1: data.ability1,
      ability2: data.ability2,
      hiddenAbility: data.hiddenAbility,
      hp: data.hp,
      attack: data.attack,
      defense: data.defense,
      spAttack: data.spAttack,
      spDefense: data.spDefense,
      speed: data.speed,
      height: data.height,
      weight: data.weight,
      basePokemonId: basePokemonId ?? null,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted) return inserted.id;

  const [found] = await db
    .select()
    .from(pokemon)
    .where(
      and(
        eq(pokemon.name, data.name),
        data.form ? eq(pokemon.form, data.form) : undefined
      )
    )
    .limit(1);
  return found.id;
}

// ---------- Main ----------

async function main() {
  const startArg = process.argv[2];
  const startIndex = startArg ? parseInt(startArg, 10) : 0;

  const list = await fetchPokemonList();
  console.log(
    `Processing ${list.length} Pokemon (starting at index ${startIndex})...`
  );

  let successCount = 0;
  let errorCount = 0;

  for (let i = startIndex; i < list.length; i++) {
    const entry = list[i];
    console.log(`[${i + 1}/${list.length}] Fetching ${entry.slug}...`);

    try {
      const html = await fetchHtml(entry.url);
      const parsed = parsePage(html);

      if (parsed.base.hp === 0 && parsed.base.attack === 0) {
        console.warn(`  ⚠ Could not parse stats for ${entry.slug}, skipping`);
        errorCount++;
        await sleep(DELAY_MS);
        continue;
      }

      // Insert base Pokemon
      const pokemonId = await upsertPokemon(parsed.base);
      console.log(
        `  ✓ ${parsed.base.name} (#${parsed.base.nationalDexNumber}) ${parsed.base.type1}/${parsed.base.type2 ?? "-"} [${parsed.base.hp}/${parsed.base.attack}/${parsed.base.defense}/${parsed.base.spAttack}/${parsed.base.spDefense}/${parsed.base.speed}]`
      );

      // Insert mega forms
      for (const mega of parsed.mega) {
        await upsertPokemon(mega, pokemonId);
        console.log(
          `  ✓ ${mega.name} (${mega.form}) [${mega.hp}/${mega.attack}/${mega.defense}/${mega.spAttack}/${mega.spDefense}/${mega.speed}]`
        );
      }

      // Insert moves
      for (const move of parsed.moves) {
        try {
          const moveId = await upsertMove(move);
          await db
            .insert(pokemonMoves)
            .values({ pokemonId, moveId, learnMethod: "standard" })
            .onConflictDoNothing();
        } catch {
          // Skip individual move errors
        }
      }
      console.log(`  ✓ ${parsed.moves.length} moves registered`);
      successCount++;
    } catch (err) {
      console.error(
        `  ✗ Error: ${err instanceof Error ? err.message : err}`
      );
      errorCount++;
    }

    await sleep(DELAY_MS);
  }

  console.log(`\nDone! Success: ${successCount}, Errors: ${errorCount}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
