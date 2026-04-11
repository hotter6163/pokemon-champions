/**
 * Scrape Pokemon Champions data from yakkun.com offer page.
 * Uses the offer page filter to get only Pokemon available in Champions (275 entries),
 * then visits each detail page to scrape full data.
 *
 * Must run with headless: false due to Cloudflare bot protection on yakkun.
 *
 * Usage:
 *   npx tsx scripts/scrape-champions-list.ts          # scrape all
 *   npx tsx scripts/scrape-champions-list.ts 50       # start from index 50
 */
import { chromium, type Page } from "playwright";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql, eq, and, isNull } from "drizzle-orm";
import { pokemon, moves, pokemonMoves } from "../packages/server/src/db/schema";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const YAKKUN = "https://yakkun.com";
const OFFER_URL =
  "https://yakkun.com/ch/zukan/offer/#scrollTop=0,mode=has_data";
const DELAY_MS = 1500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const TYPE_MAP: Record<string, string> = {
  ノーマル: "Normal",
  ほのお: "Fire",
  みず: "Water",
  でんき: "Electric",
  くさ: "Grass",
  こおり: "Ice",
  かくとう: "Fighting",
  どく: "Poison",
  じめん: "Ground",
  ひこう: "Flying",
  エスパー: "Psychic",
  むし: "Bug",
  いわ: "Rock",
  ゴースト: "Ghost",
  ドラゴン: "Dragon",
  あく: "Dark",
  はがね: "Steel",
  フェアリー: "Fairy",
};

const CATEGORY_MAP: Record<string, string> = {
  物理: "Physical",
  特殊: "Special",
  変化: "Status",
};

// ---------- Evaluate scripts (plain JS strings to avoid tsx __name issues) ----------

const OFFER_LIST_SCRIPT = `
(() => {
  var results = [];
  var items = document.querySelectorAll(".pokemon_list > li:not(.nodata)");
  items.forEach(function(li) {
    var dexNo = parseInt(li.getAttribute("data-no") || "0");
    var link = li.querySelector(".name a");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    var name = link.textContent.trim();
    // Remove icon text if present
    var icon = link.querySelector("i");
    if (icon) {
      name = name.replace(icon.textContent || "", "").trim();
    }
    results.push({ dexNo: dexNo, name: name, href: href });
  });
  return results;
})()
`;

const DETAIL_SCRIPT = `
(() => {
  var body = document.body.textContent || "";
  var r = {};

  r.nameJa = (document.querySelector("h2") || {}).textContent || "";
  r.nameJa = r.nameJa.replace("関連ポケモン", "").trim();

  r.nameEn = (body.match(/英語名\\s*(\\w[\\w\\s.':-]*)/) || [])[1] || null;
  if (r.nameEn) r.nameEn = r.nameEn.trim();
  r.dexNumber = parseInt((body.match(/全国No\\.(\\d+)/) || [])[1] || "0");
  r.height = parseFloat((body.match(/高さ([\\d.]+)m/) || [])[1] || "0") || null;
  r.weight = parseFloat((body.match(/重さ([\\d.]+)kg/) || [])[1] || "0") || null;

  // Types
  var types = [];
  var typeRow = null;
  document.querySelectorAll("tr").forEach(function(tr) {
    var c1 = tr.querySelector("td.c1");
    if (c1 && c1.textContent.trim() === "タイプ") typeRow = tr;
  });
  if (typeRow) {
    typeRow.querySelectorAll("ul.type img[alt]").forEach(function(img) {
      types.push((img.getAttribute("alt") || "").replace("タイプ", "").trim());
    });
  }
  r.types = types;

  // Abilities
  var abilities = [];
  document.querySelectorAll('a[href*="search/?tokusei="]').forEach(function(el) {
    var t = (el.textContent || "").trim();
    if (t) abilities.push({ name: t.startsWith("*") ? t.slice(1) : t, isHidden: t.startsWith("*") });
  });
  r.abilities = abilities;

  // Stats
  var stats = [];
  var statLabels = ["HP", "こうげき", "ぼうぎょ", "とくこう", "とくぼう", "すばやさ"];
  var inStats = false;
  document.querySelectorAll("tr").forEach(function(row) {
    var th = row.querySelector("th");
    if (th && th.textContent.indexOf("種族値") >= 0) { inStats = true; return; }
    if (th && th.textContent.indexOf("実数値") >= 0) { inStats = false; return; }
    if (!inStats) return;
    var c1 = row.querySelector("td.c1");
    var label = c1 ? c1.textContent.trim() : "";
    if (statLabels.indexOf(label) >= 0) {
      var leftCell = row.querySelector("td.left");
      if (leftCell) {
        var m = leftCell.textContent.match(/\\u00a0(\\d+)/);
        if (!m) m = leftCell.textContent.match(/\\s(\\d+)/);
        if (m) stats.push(parseInt(m[1]));
      }
    }
  });
  r.stats = stats;

  // Moves - only before the "past_move" separator (没収された技)
  var moves = [];
  var pastMoveEl = document.getElementById("past_move");
  document.querySelectorAll("tr.move_main_row").forEach(function(mainRow) {
    // Skip moves that come after the past_move separator
    if (pastMoveEl && (pastMoveEl.compareDocumentPosition(mainRow) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
    var nameEl = mainRow.querySelector(".move_name a");
    var name = nameEl ? nameEl.textContent.trim() : "";
    if (!name) return;
    var detail = mainRow.nextElementSibling;
    if (!detail || !detail.classList.contains("move_detail_row")) return;
    var cells = detail.querySelectorAll("td");
    if (cells.length < 5) return;
    function pn(c) { var t = c ? c.textContent.trim() : ""; var n = parseInt(t); return isNaN(n) ? null : n; }
    moves.push({
      name: name,
      type: cells[0].textContent.trim(),
      category: cells[1].textContent.trim(),
      power: pn(cells[2]),
      accuracy: pn(cells[3]),
      pp: pn(cells[4])
    });
  });
  r.moves = moves;

  return r;
})()
`;

// ---------- Form detection ----------

function detectForm(name: string, href: string): string | null {
  // Name-based detection
  if (name.includes("メガ") && name.includes("X")) return "Mega X";
  if (name.includes("メガ") && name.includes("Y")) return "Mega Y";
  if (name.includes("メガ")) return "Mega";
  if (name.includes("アローラ")) return "Alolan";
  if (name.includes("ガラル")) return "Galarian";
  if (name.includes("ヒスイ")) return "Hisui";
  if (name.includes("パルデア")) return "Paldean";

  // Parenthetical form name detection: e.g. "ルガルガン(まひる)" -> "まひる"
  const parenMatch = name.match(/\((.+?)\)$/);
  if (parenMatch) return parenMatch[1];

  // URL suffix detection as fallback
  const suffixMatch = href.match(/\/n\d+([a-z]+)$/);
  if (suffixMatch) {
    const suffix = suffixMatch[1];
    // Only map known region/mega suffixes; other suffixes use name as form
    if (suffix === "m") return "Mega";
    if (suffix === "x") return "Mega X";
    if (suffix === "y") return "Mega Y";
    if (suffix === "a") return "Alolan";
    if (suffix === "g") return "Galarian";
    if (suffix === "p") return "Paldean";
    // Unknown suffix = use the Japanese name itself as the form name
    return name;
  }

  return null;
}

// ---------- DB operations ----------

async function truncateTables() {
  console.log("Truncating pokemon_moves, moves, pokemon tables...");
  await db.execute(sql`TRUNCATE TABLE pokemon_moves CASCADE`);
  await db.execute(sql`TRUNCATE TABLE moves CASCADE`);
  await db.execute(sql`TRUNCATE TABLE pokemon CASCADE`);
  console.log("Tables truncated. (types, type_effectiveness, items preserved)");
}

async function upsertPokemon(data: {
  nationalDexNumber: number;
  name: string;
  nameJa: string;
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
}): Promise<number> {
  const condition = data.form
    ? and(eq(pokemon.name, data.name), eq(pokemon.form, data.form))
    : and(eq(pokemon.name, data.name), isNull(pokemon.form));

  const [existing] = await db
    .select()
    .from(pokemon)
    .where(condition!)
    .limit(1);
  if (existing) {
    await db.update(pokemon).set(data).where(eq(pokemon.id, existing.id));
    return existing.id;
  }

  const [inserted] = await db
    .insert(pokemon)
    .values(data)
    .onConflictDoNothing()
    .returning();
  return inserted?.id ?? 0;
}

async function upsertMove(move: {
  nameJa: string;
  type: string;
  category: string;
  power: number | null;
  accuracy: number | null;
  pp: number | null;
}): Promise<number> {
  const [existing] = await db
    .select()
    .from(moves)
    .where(eq(moves.nameJa, move.nameJa))
    .limit(1);
  if (existing) return existing.id;

  const [byName] = await db
    .select()
    .from(moves)
    .where(eq(moves.name, move.nameJa))
    .limit(1);
  if (byName) {
    await db
      .update(moves)
      .set({ nameJa: move.nameJa })
      .where(eq(moves.id, byName.id));
    return byName.id;
  }

  const [inserted] = await db
    .insert(moves)
    .values({
      name: move.nameJa,
      nameJa: move.nameJa,
      type: move.type,
      category: move.category,
      power: move.power,
      accuracy: move.accuracy,
      pp: move.pp,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted) return inserted.id;
  const [found] = await db
    .select()
    .from(moves)
    .where(eq(moves.name, move.nameJa))
    .limit(1);
  return found?.id ?? 0;
}

// ---------- Main ----------

interface OfferEntry {
  dexNo: number;
  name: string;
  href: string;
}

async function main() {
  const startIndex = parseInt(process.argv[2] ?? "0", 10);

  // Step 1: Launch browser (headless: false for Cloudflare bypass)
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Step 2: Visit offer page and extract visible pokemon list
  console.log(`Navigating to offer page: ${OFFER_URL}`);
  await page.goto(OFFER_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000); // Wait for Cloudflare and page scripts

  const entries: OfferEntry[] = await page.evaluate(OFFER_LIST_SCRIPT);
  console.log(`Found ${entries.length} visible Pokemon entries.`);

  if (entries.length === 0) {
    console.error("No entries found. Cloudflare may have blocked the request.");
    await browser.close();
    process.exit(1);
  }

  // Log first few entries for verification
  for (let i = 0; i < Math.min(5, entries.length); i++) {
    console.log(
      `  [${i}] #${entries[i].dexNo} ${entries[i].name} -> ${entries[i].href}`
    );
  }

  // Step 3: Truncate tables (only if starting from 0)
  if (startIndex === 0) {
    await truncateTables();
  } else {
    console.log(
      `Resuming from index ${startIndex}, skipping table truncation.`
    );
  }

  // Step 4: Visit each detail page and scrape data
  console.log(
    `\nProcessing ${entries.length} entries (starting at index ${startIndex})...`
  );

  let success = 0;
  let errors = 0;

  for (let i = startIndex; i < entries.length; i++) {
    const entry = entries[i];
    console.log(
      `[${i + 1}/${entries.length}] #${entry.dexNo} ${entry.name} (${entry.href})`
    );

    try {
      await page.goto(`${YAKKUN}${entry.href}`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForTimeout(DELAY_MS);

      const data: any = await page.evaluate(DETAIL_SCRIPT);

      if (!data.stats || data.stats.length < 6) {
        console.warn("  ! Could not parse stats, skipping");
        errors++;
        continue;
      }

      // Determine form from entry name and href
      const form = detectForm(entry.name, entry.href);

      const normalAbilities = data.abilities.filter(
        (a: any) => !a.isHidden
      );
      const hidden = data.abilities.find((a: any) => a.isHidden);

      const pokemonId = await upsertPokemon({
        nationalDexNumber: data.dexNumber || entry.dexNo,
        name: data.nameEn ?? entry.name,
        nameJa: entry.name,
        form,
        type1: TYPE_MAP[data.types[0]] ?? data.types[0] ?? "Normal",
        type2: data.types[1]
          ? (TYPE_MAP[data.types[1]] ?? data.types[1])
          : null,
        ability1: normalAbilities[0]?.name ?? null,
        ability2: normalAbilities[1]?.name ?? null,
        hiddenAbility: hidden?.name ?? null,
        hp: data.stats[0],
        attack: data.stats[1],
        defense: data.stats[2],
        spAttack: data.stats[3],
        spDefense: data.stats[4],
        speed: data.stats[5],
        height: data.height,
        weight: data.weight,
      });

      console.log(
        `  OK ${entry.name}(${data.nameEn ?? "?"}) #${data.dexNumber || entry.dexNo} ` +
          `${TYPE_MAP[data.types[0]] ?? "?"}/${TYPE_MAP[data.types[1]] ?? "-"} ` +
          `[${data.stats.join("/")}]`
      );

      // Upsert moves and pokemon_moves
      let moveCount = 0;
      for (const m of data.moves) {
        try {
          const moveId = await upsertMove({
            nameJa: m.name,
            type: TYPE_MAP[m.type] ?? m.type,
            category: CATEGORY_MAP[m.category] ?? m.category,
            power: m.power,
            accuracy: m.accuracy,
            pp: m.pp,
          });
          if (moveId > 0 && pokemonId > 0) {
            await db
              .insert(pokemonMoves)
              .values({ pokemonId, moveId, learnMethod: "standard" })
              .onConflictDoNothing();
            moveCount++;
          }
        } catch {
          /* skip individual move errors */
        }
      }
      console.log(`  OK ${moveCount} moves`);
      success++;
    } catch (err) {
      console.error(
        `  X Error: ${err instanceof Error ? err.message : err}`
      );
      errors++;
    }

    // Delay between pages
    await sleep(DELAY_MS);
  }

  // Done
  await browser.close();
  console.log(`\nDone! Success: ${success}, Errors: ${errors}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
