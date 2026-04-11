/**
 * Scrape Pokemon Champions data from yakkun.com using Playwright.
 * Uses Serebii's Champions list to determine which Pokemon are available,
 * then fetches detailed data from yakkun.
 *
 * Must run with headless: false due to Cloudflare bot protection on yakkun.
 *
 * Usage:
 *   npx tsx scripts/scrape-yakkun.ts          # scrape all
 *   npx tsx scripts/scrape-yakkun.ts 50       # start from index 50
 */
import { chromium, type Page } from "playwright";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pokemon, moves, pokemonMoves, items } from "../packages/server/src/db/schema";
import { eq, and, isNull } from "drizzle-orm";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const YAKKUN = "https://yakkun.com";
const SEREBII_LIST = "https://www.serebii.net/pokemonchampions/pokemon.shtml";
const DELAY_MS = 2000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const TYPE_MAP: Record<string, string> = {
  ノーマル: "Normal", ほのお: "Fire", みず: "Water", でんき: "Electric",
  くさ: "Grass", こおり: "Ice", かくとう: "Fighting", どく: "Poison",
  じめん: "Ground", ひこう: "Flying", エスパー: "Psychic", むし: "Bug",
  いわ: "Rock", ゴースト: "Ghost", ドラゴン: "Dragon", あく: "Dark",
  はがね: "Steel", フェアリー: "Fairy",
};

const CATEGORY_MAP: Record<string, string> = {
  物理: "Physical", 特殊: "Special", 変化: "Status",
};

// ---------- Evaluate scripts (plain JS to avoid tsx __name issues) ----------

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

  // Moves
  var moves = [];
  document.querySelectorAll("tr.move_main_row").forEach(function(mainRow) {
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

  // Form links (to discover mega/regional variants)
  var forms = [];
  document.querySelectorAll('a[href*="/ch/zukan/n"]').forEach(function(el) {
    var href = el.getAttribute("href") || "";
    var text = (el.textContent || "").trim();
    if (href.match(/\\/n\\d+[a-z]+$/) && (text.indexOf("メガ") >= 0 || text.indexOf("アローラ") >= 0 || text.indexOf("ガラル") >= 0 || text.indexOf("ヒスイ") >= 0 || text.indexOf("パルデア") >= 0)) {
      forms.push({ nameJa: text, href: href });
    }
  });
  r.forms = forms;

  return r;
})()
`;

const ITEMS_SCRIPT = `
(() => {
  var results = [];
  document.querySelectorAll("tr").forEach(function(row) {
    var nameLink = row.querySelector('a[href*="item.htm?no="]');
    if (!nameLink) return;
    var name = nameLink.textContent.trim();
    var cells = row.querySelectorAll("td");
    var effect = cells.length > 0 ? cells[cells.length - 1].textContent.trim() : "";
    if (name && effect && name !== effect) results.push({ name: name, effect: effect });
  });
  return results;
})()
`;

// ---------- Step 1: Get Champions Pokemon list from Serebii ----------

interface ChampionsEntry {
  slug: string;
  dexNumber: number;
}

async function getChampionsSlugs(): Promise<ChampionsEntry[]> {
  console.log("Fetching Champions Pokemon list from Serebii...");
  const res = await fetch(SEREBII_LIST, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
  });
  const html = await res.text();

  const seen = new Set<string>();
  const entries: ChampionsEntry[] = [];
  const re = /\/pokedex-champions\/([a-z0-9._-]+)\//gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    if (slug.includes(".shtml") || seen.has(slug)) continue;
    seen.add(slug);
    entries.push({ slug, dexNumber: 0 });
  }
  console.log(`Found ${entries.length} Champions Pokemon.`);
  return entries;
}

// Serebii slug -> yakkun dex number mapping needs the dex number
// We'll get dex numbers from yakkun pages directly

// ---------- Step 2: Build yakkun URL list ----------

// Map Serebii slug to yakkun path pattern
// yakkun uses /ch/zukan/n{dexNumber} for base, n{dex}m for mega, etc.
// We need to know each Pokemon's dex number to build the URL.
// Strategy: fetch yakkun's full list, build a name->href map, then match.

async function buildYakkunMap(page: Page): Promise<Map<string, { nameJa: string; href: string }[]>> {
  console.log("Building yakkun name map...");
  await page.goto(`${YAKKUN}/ch/zukan/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const allEntries: { nameJa: string; href: string; dexNum: number; suffix: string }[] = await page.evaluate(`
    (() => {
      var results = [];
      var seen = {};
      document.querySelectorAll('a[href*="/ch/zukan/n"]').forEach(function(el) {
        var href = el.getAttribute("href") || "";
        var name = (el.textContent || "").trim();
        if (!href || seen[href]) return;
        var m = href.match(/\\/n(\\d+)([a-z]*)$/);
        if (!m) return;
        seen[href] = true;
        results.push({ nameJa: name, href: href, dexNum: parseInt(m[1]), suffix: m[2] || "" });
      });
      return results;
    })()
  `);

  // Group by dex number
  const byDex = new Map<number, typeof allEntries>();
  for (const e of allEntries) {
    const list = byDex.get(e.dexNum) ?? [];
    list.push(e);
    byDex.set(e.dexNum, list);
  }

  // Build name map: English name (lowercase) -> entries
  // We'll match serebii slugs to dex numbers later
  const byNameJa = new Map<string, { nameJa: string; href: string }[]>();
  for (const e of allEntries) {
    const key = e.nameJa;
    const list = byNameJa.get(key) ?? [];
    list.push({ nameJa: e.nameJa, href: e.href });
    byNameJa.set(key, list);
  }

  console.log(`Yakkun map: ${allEntries.length} entries, ${byDex.size} unique dex numbers.`);
  return byNameJa;
}

interface TargetEntry {
  nameJa: string;
  href: string;
  serebiiSlug: string;
}

async function buildTargetList(
  page: Page,
  championsSlugs: ChampionsEntry[]
): Promise<TargetEntry[]> {
  // Step 1: Get all yakkun entries with their English names
  // We visit each yakkun list page and scrape the full list, then
  // for matching we'll visit a few yakkun pages to get English names.
  // Better approach: yakkun's list has dex numbers in hrefs.
  // Serebii slugs are English names. We need slug -> dex number.
  // Let's get this from yakkun by visiting a base form page for each slug.
  // But that's too slow. Instead, use a static lookup.

  // Get yakkun full list
  await page.goto(`${YAKKUN}/ch/zukan/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const allYakkun: { nameJa: string; href: string; dexNum: number; suffix: string }[] = await page.evaluate(`
    (() => {
      var results = [];
      var seen = {};
      document.querySelectorAll('a[href*="/ch/zukan/n"]').forEach(function(el) {
        var href = el.getAttribute("href") || "";
        var name = (el.textContent || "").trim();
        if (!href || seen[href]) return;
        var m = href.match(/\\/n(\\d+)([a-z]*)$/);
        if (!m) return;
        seen[href] = true;
        results.push({ nameJa: name, href: href, dexNum: parseInt(m[1]), suffix: m[2] || "" });
      });
      return results;
    })()
  `);

  // Build dex number -> yakkun entries map
  const yakkunByDex = new Map<number, typeof allYakkun>();
  for (const e of allYakkun) {
    const list = yakkunByDex.get(e.dexNum) ?? [];
    list.push(e);
    yakkunByDex.set(e.dexNum, list);
  }

  // Get dex numbers from PokeAPI (slug = english name = PokeAPI identifier)
  console.log("Fetching dex numbers from PokeAPI...");
  const slugToDex = new Map<string, number>();

  // Batch fetch with concurrency limit
  const BATCH = 10;
  for (let b = 0; b < championsSlugs.length; b += BATCH) {
    const batch = championsSlugs.slice(b, b + BATCH);
    const results = await Promise.allSettled(
      batch.map(async (cs) => {
        // Handle special slug names
        let apiSlug = cs.slug;
        // mr.rime -> mr-rime, kommo-o stays as-is
        if (apiSlug === "mr.rime") apiSlug = "mr-rime";

        const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${apiSlug}`);
        if (!res.ok) return null;
        const data = await res.json();
        return { slug: cs.slug, dex: data.id as number };
      })
    );
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        slugToDex.set(r.value.slug, r.value.dex);
      }
    }
  }

  console.log(`Mapped ${slugToDex.size}/${championsSlugs.length} slugs to dex numbers.`);

  // Build target list
  const targets: TargetEntry[] = [];
  const usedHrefs = new Set<string>();

  for (const cs of championsSlugs) {
    const dex = slugToDex.get(cs.slug);
    if (!dex) {
      console.warn(`  ⚠ No dex number for: ${cs.slug}`);
      continue;
    }

    const yakkunEntries = yakkunByDex.get(dex) ?? [];
    if (yakkunEntries.length === 0) {
      console.warn(`  ⚠ No yakkun entry for dex #${dex} (${cs.slug})`);
      continue;
    }

    const validSuffixes = ["", "m", "x", "y", "a", "g", "h", "p", "t", "s"];
    for (const ye of yakkunEntries) {
      if (usedHrefs.has(ye.href)) continue;
      if (!validSuffixes.includes(ye.suffix)) continue;
      usedHrefs.add(ye.href);
      targets.push({ nameJa: ye.nameJa, href: ye.href, serebiiSlug: cs.slug });
    }
  }

  console.log(`Target list: ${targets.length} entries for ${championsSlugs.length} Champions Pokemon.`);
  return targets;
}

// ---------- DB ----------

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
  hp: number; attack: number; defense: number;
  spAttack: number; spDefense: number; speed: number;
  height: number | null; weight: number | null;
}): Promise<number> {
  const condition = data.form
    ? and(eq(pokemon.name, data.name), eq(pokemon.form, data.form))
    : and(eq(pokemon.name, data.name), isNull(pokemon.form));

  const [existing] = await db.select().from(pokemon).where(condition).limit(1);
  if (existing) {
    await db.update(pokemon).set(data).where(eq(pokemon.id, existing.id));
    return existing.id;
  }

  const [inserted] = await db.insert(pokemon).values(data).onConflictDoNothing().returning();
  return inserted?.id ?? 0;
}

async function upsertMove(move: {
  nameJa: string; type: string; category: string;
  power: number | null; accuracy: number | null; pp: number | null;
}): Promise<number> {
  const [existing] = await db.select().from(moves).where(eq(moves.nameJa, move.nameJa)).limit(1);
  if (existing) return existing.id;

  const [byName] = await db.select().from(moves).where(eq(moves.name, move.nameJa)).limit(1);
  if (byName) {
    await db.update(moves).set({ nameJa: move.nameJa }).where(eq(moves.id, byName.id));
    return byName.id;
  }

  const [inserted] = await db.insert(moves).values({
    name: move.nameJa, nameJa: move.nameJa,
    type: move.type, category: move.category,
    power: move.power, accuracy: move.accuracy, pp: move.pp,
  }).onConflictDoNothing().returning();

  if (inserted) return inserted.id;
  const [found] = await db.select().from(moves).where(eq(moves.name, move.nameJa)).limit(1);
  return found?.id ?? 0;
}

// ---------- Main ----------

async function main() {
  const startIndex = parseInt(process.argv[2] ?? "0", 10);

  // Step 1: Get Champions-only slugs from Serebii
  const championsSlugs = await getChampionsSlugs();

  // Step 2: Launch browser and build target list
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  const targets = await buildTargetList(page, championsSlugs);

  console.log(`\nProcessing ${targets.length} entries (starting at ${startIndex})...`);

  let success = 0;
  let errors = 0;

  for (let i = startIndex; i < targets.length; i++) {
    const entry = targets[i];
    console.log(`[${i + 1}/${targets.length}] ${entry.nameJa} (${entry.href})`);

    try {
      await page.goto(`${YAKKUN}${entry.href}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(DELAY_MS);

      const data: any = await page.evaluate(DETAIL_SCRIPT);

      if (!data.stats || data.stats.length < 6) {
        console.warn("  ⚠ Could not parse stats, skipping");
        errors++;
        continue;
      }

      // Determine form
      let form: string | null = null;
      const n = entry.nameJa;
      if (n.includes("メガ") && n.includes("X")) form = "Mega X";
      else if (n.includes("メガ") && n.includes("Y")) form = "Mega Y";
      else if (n.includes("メガ")) form = "Mega";
      else if (n.includes("アローラ")) form = "Alolan";
      else if (n.includes("ガラル")) form = "Galarian";
      else if (n.includes("ヒスイ")) form = "Hisui";
      else if (n.includes("パルデア")) form = "Paldean";

      const normalAbilities = data.abilities.filter((a: any) => !a.isHidden);
      const hidden = data.abilities.find((a: any) => a.isHidden);

      const pokemonId = await upsertPokemon({
        nationalDexNumber: data.dexNumber,
        name: data.nameEn ?? entry.nameJa,
        nameJa: entry.nameJa,
        form,
        type1: TYPE_MAP[data.types[0]] ?? data.types[0] ?? "Normal",
        type2: data.types[1] ? (TYPE_MAP[data.types[1]] ?? data.types[1]) : null,
        ability1: normalAbilities[0]?.name ?? null,
        ability2: normalAbilities[1]?.name ?? null,
        hiddenAbility: hidden?.name ?? null,
        hp: data.stats[0], attack: data.stats[1], defense: data.stats[2],
        spAttack: data.stats[3], spDefense: data.stats[4], speed: data.stats[5],
        height: data.height, weight: data.weight,
      });

      console.log(
        `  ✓ ${entry.nameJa}(${data.nameEn ?? "?"}) #${data.dexNumber} ${TYPE_MAP[data.types[0]] ?? "?"}/${TYPE_MAP[data.types[1]] ?? "-"} [${data.stats.join("/")}]`
      );

      // Moves
      let moveCount = 0;
      for (const m of data.moves) {
        try {
          const moveId = await upsertMove({
            nameJa: m.name,
            type: TYPE_MAP[m.type] ?? m.type,
            category: CATEGORY_MAP[m.category] ?? m.category,
            power: m.power, accuracy: m.accuracy, pp: m.pp,
          });
          if (moveId > 0 && pokemonId > 0) {
            await db.insert(pokemonMoves)
              .values({ pokemonId, moveId, learnMethod: "standard" })
              .onConflictDoNothing();
            moveCount++;
          }
        } catch { /* skip */ }
      }
      console.log(`  ✓ ${moveCount} moves`);
      success++;
    } catch (err) {
      console.error(`  ✗ ${err instanceof Error ? err.message : err}`);
      errors++;
    }
  }

  // Items
  try {
    console.log("\nScraping items...");
    await page.goto(`${YAKKUN}/ch/item.htm`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
    const itemData: any[] = await page.evaluate(ITEMS_SCRIPT);
    console.log(`Found ${itemData.length} items.`);
    for (const item of itemData) {
      let category = "held_item";
      if (item.name.endsWith("のみ")) category = "berry";
      if (item.effect.includes("メガシンカ")) category = "mega_stone";
      await db.insert(items)
        .values({ name: item.name, nameJa: item.name, category, effect: item.effect })
        .onConflictDoNothing();
    }
    console.log("Items done.");
  } catch (err) {
    console.error("Items failed:", err);
  }

  await browser.close();
  console.log(`\nDone! Success: ${success}, Errors: ${errors}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
