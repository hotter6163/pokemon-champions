import { chromium } from "playwright";

const BASE_URL = "https://yakkun.com";

const EXTRACT_SCRIPT = `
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
    function parseNum(c) { var t = c ? c.textContent.trim() : ""; var n = parseInt(t); return isNaN(n) ? null : n; }
    moves.push({
      name: name,
      type: cells[0].textContent.trim(),
      category: cells[1].textContent.trim(),
      power: parseNum(cells[2]),
      accuracy: parseNum(cells[3]),
      pp: parseNum(cells[4])
    });
  });
  r.moves = moves;
  r.moveCount = moves.length;

  return r;
})()
`;

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  await page.goto(`${BASE_URL}/ch/zukan/#mode=has_data`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const entries: { nameJa: string; href: string }[] = await page.evaluate(`
    (() => {
      var seen = {};
      var results = [];
      document.querySelectorAll('a[href*="/ch/zukan/n"]').forEach(function(el) {
        var href = el.getAttribute("href") || "";
        var name = (el.textContent || "").trim();
        if (!href || seen[href] || !href.match(/\\/n\\d+/)) return;
        seen[href] = true;
        results.push({ nameJa: name, href: href });
      });
      return results;
    })()
  `);

  console.log(`Total: ${entries.length}`);

  const TYPE_MAP: Record<string, string> = {
    ノーマル: "Normal", ほのお: "Fire", みず: "Water", でんき: "Electric",
    くさ: "Grass", こおり: "Ice", かくとう: "Fighting", どく: "Poison",
    じめん: "Ground", ひこう: "Flying", エスパー: "Psychic", むし: "Bug",
    いわ: "Rock", ゴースト: "Ghost", ドラゴン: "Dragon", あく: "Dark",
    はがね: "Steel", フェアリー: "Fairy",
  };

  for (let i = 0; i < Math.min(8, entries.length); i++) {
    const entry = entries[i];
    console.log(`\n--- [${i+1}] ${entry.nameJa} (${entry.href}) ---`);

    await page.goto(`${BASE_URL}${entry.href}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);

    const data: any = await page.evaluate(EXTRACT_SCRIPT);

    console.log(`  nameEn: ${data.nameEn}`);
    console.log(`  dex: #${data.dexNumber}`);
    console.log(`  types: ${data.types.map((t: string) => TYPE_MAP[t] ?? t).join("/")}`);
    console.log(`  abilities: ${data.abilities.map((a: any) => `${a.name}${a.isHidden ? "(H)" : ""}`).join(", ")}`);
    console.log(`  stats: ${data.stats?.join("/") ?? "FAILED"} (${data.stats?.length ?? 0} values)`);
    console.log(`  moves: ${data.moveCount}`);
    if (data.moves.length > 0) {
      console.log(`  first 3 moves:`, data.moves.slice(0, 3));
    }
  }

  await browser.close();
}

main().catch(console.error);
