/**
 * Scrape the 8 Pokemon that were missed due to PokeAPI slug mismatch.
 * Uses yakkun dex numbers directly.
 */
import { chromium } from "playwright";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pokemon, moves, pokemonMoves } from "../packages/server/src/db/schema";
import { eq, and, isNull } from "drizzle-orm";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/pokemon_champions";
const client = postgres(connectionString);
const db = drizzle(client);

const YAKKUN = "https://yakkun.com";
const DELAY_MS = 2000;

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

// slug -> { dexNumber, yakkunPaths }
const MISSING: { slug: string; dex: number; paths: string[] }[] = [
  { slug: "meowstic",   dex: 678, paths: ["/ch/zukan/n678", "/ch/zukan/n678f"] },
  { slug: "aegislash",  dex: 681, paths: ["/ch/zukan/n681"] },
  { slug: "gourgeist",  dex: 711, paths: ["/ch/zukan/n711"] },
  { slug: "lycanroc",   dex: 745, paths: ["/ch/zukan/n745", "/ch/zukan/n745m", "/ch/zukan/n745d"] },
  { slug: "mimikyu",    dex: 778, paths: ["/ch/zukan/n778"] },
  { slug: "morpeko",    dex: 877, paths: ["/ch/zukan/n877"] },
  { slug: "basculegion", dex: 902, paths: ["/ch/zukan/n902", "/ch/zukan/n902f"] },
  { slug: "maushold",   dex: 925, paths: ["/ch/zukan/n925"] },
];

const DETAIL_SCRIPT = `
(() => {
  var body = document.body.textContent || "";
  var r = {};
  r.nameEn = (body.match(/英語名\\s*(\\w[\\w\\s.':-]*)/) || [])[1] || null;
  if (r.nameEn) r.nameEn = r.nameEn.trim();
  r.dexNumber = parseInt((body.match(/全国No\\.(\\d+)/) || [])[1] || "0");
  r.height = parseFloat((body.match(/高さ([\\d.]+)m/) || [])[1] || "0") || null;
  r.weight = parseFloat((body.match(/重さ([\\d.]+)kg/) || [])[1] || "0") || null;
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
  var abilities = [];
  document.querySelectorAll('a[href*="search/?tokusei="]').forEach(function(el) {
    var t = (el.textContent || "").trim();
    if (t) abilities.push({ name: t.startsWith("*") ? t.slice(1) : t, isHidden: t.startsWith("*") });
  });
  r.abilities = abilities;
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
    moves.push({ name: name, type: cells[0].textContent.trim(), category: cells[1].textContent.trim(), power: pn(cells[2]), accuracy: pn(cells[3]), pp: pn(cells[4]) });
  });
  r.moves = moves;
  return r;
})()
`;

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  for (const entry of MISSING) {
    for (const path of entry.paths) {
      const nameJa = path.split("/").pop() ?? "";
      console.log(`\nFetching ${entry.slug} -> ${path}`);

      await page.goto(`${YAKKUN}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(DELAY_MS);

      const data: any = await page.evaluate(DETAIL_SCRIPT);
      if (!data.stats || data.stats.length < 6) {
        console.warn("  ⚠ No stats, skipping");
        continue;
      }

      // Get actual name from page
      const pageNameJa: string = await page.evaluate(`
        (() => {
          var h = document.querySelector("h2");
          var t = h ? h.textContent.trim() : "";
          return t.replace("関連ポケモン", "").trim();
        })()
      `) as string;
      const actualNameJa = pageNameJa || entry.slug;

      let form: string | null = null;
      if (actualNameJa.includes("メガ")) form = "Mega";
      // Lycanroc forms
      if (path.endsWith("m")) form = path.includes("745") ? "Midnight" : "Mega";
      if (path.endsWith("d")) form = "Dusk";
      if (path.endsWith("f")) form = "Female";

      const normalAbilities = data.abilities.filter((a: any) => !a.isHidden);
      const hidden = data.abilities.find((a: any) => a.isHidden);

      const [inserted] = await db.insert(pokemon).values({
        nationalDexNumber: data.dexNumber,
        name: data.nameEn ?? entry.slug,
        nameJa: actualNameJa,
        form,
        type1: TYPE_MAP[data.types[0]] ?? data.types[0] ?? "Normal",
        type2: data.types[1] ? (TYPE_MAP[data.types[1]] ?? data.types[1]) : null,
        ability1: normalAbilities[0]?.name ?? null,
        ability2: normalAbilities[1]?.name ?? null,
        hiddenAbility: hidden?.name ?? null,
        hp: data.stats[0], attack: data.stats[1], defense: data.stats[2],
        spAttack: data.stats[3], spDefense: data.stats[4], speed: data.stats[5],
        height: data.height, weight: data.weight,
      }).onConflictDoNothing().returning();

      const pokemonId = inserted?.id;
      if (!pokemonId) { console.warn("  ⚠ Already exists or insert failed"); continue; }

      console.log(`  ✓ ${actualNameJa}(${data.nameEn}) #${data.dexNumber} ${TYPE_MAP[data.types[0]] ?? "?"}/${TYPE_MAP[data.types[1]] ?? "-"} [${data.stats.join("/")}]`);

      for (const m of data.moves) {
        const [existing] = await db.select().from(moves).where(eq(moves.nameJa, m.name)).limit(1);
        let moveId = existing?.id;
        if (!moveId) {
          const [ins] = await db.insert(moves).values({
            name: m.name, nameJa: m.name,
            type: TYPE_MAP[m.type] ?? m.type,
            category: CATEGORY_MAP[m.category] ?? m.category,
            power: m.power, accuracy: m.accuracy, pp: m.pp,
          }).onConflictDoNothing().returning();
          moveId = ins?.id;
          if (!moveId) {
            const [f] = await db.select().from(moves).where(eq(moves.name, m.name)).limit(1);
            moveId = f?.id;
          }
        }
        if (moveId) {
          await db.insert(pokemonMoves).values({ pokemonId, moveId, learnMethod: "standard" }).onConflictDoNothing();
        }
      }
      console.log(`  ✓ ${data.moves.length} moves`);

      await sleep(DELAY_MS);
    }
  }

  await browser.close();
  console.log("\nDone!");
  process.exit(0);
}

main().catch(console.error);
