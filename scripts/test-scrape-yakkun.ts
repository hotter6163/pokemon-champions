/**
 * Quick test: scrape first 5 Pokemon from yakkun to verify parsing works.
 * Does NOT write to DB.
 */
import { chromium, type Page } from "playwright";

const BASE_URL = "https://yakkun.com";

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Get list
  await page.goto(`${BASE_URL}/ch/zukan/#mode=has_data`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(3000);

  const entries = await page.$$eval('a[href*="/ch/zukan/n"]', (els) => {
    const seen = new Set<string>();
    return els
      .map((el) => ({
        name: (el.textContent ?? "").trim(),
        href: el.getAttribute("href") ?? "",
      }))
      .filter((e) => {
        if (seen.has(e.href)) return false;
        seen.add(e.href);
        return true;
      });
  });

  console.log(`Total entries: ${entries.length}`);

  // Test first 5
  for (let i = 0; i < Math.min(5, entries.length); i++) {
    const entry = entries[i];
    console.log(`\n--- [${i + 1}] ${entry.name} (${entry.href}) ---`);

    await page.goto(`${BASE_URL}${entry.href}`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(2000);

    const data = await page.evaluate(() => {
      const body = document.body.textContent ?? "";
      const result: Record<string, any> = {};

      // Name
      result.name = document.querySelector("h2")?.textContent?.trim();

      // English name
      const enMatch = body.match(/英語名\s*(\w[\w\s.-]*)/);
      result.nameEn = enMatch?.[1]?.trim();

      // Dex number
      const dexMatch = body.match(/全国No\.(\d+)/);
      result.dexNumber = dexMatch ? parseInt(dexMatch[1]) : null;

      // Types
      const typeLinks = document.querySelectorAll('a[href*="type_list"]');
      result.types = Array.from(typeLinks)
        .map((el) => el.textContent?.trim())
        .filter(Boolean);

      // Abilities
      const abilityLinks = document.querySelectorAll('a[href*="/ch/ability/"]');
      result.abilities = Array.from(abilityLinks)
        .map((el) => el.textContent?.trim())
        .filter((t) => t && t.length < 20);

      // Stats
      const tables = document.querySelectorAll("table");
      for (const table of tables) {
        const text = table.textContent ?? "";
        if (text.includes("HP") && text.includes("こうげき") && text.includes("すばやさ")) {
          const rows = table.querySelectorAll("tr");
          for (const row of rows) {
            const cells = row.querySelectorAll("td, th");
            const values = Array.from(cells).map((c) => c.textContent?.trim());
            const nums = values.filter((v) => /^\d+$/.test(v ?? ""));
            if (nums.length >= 6) {
              result.stats = nums.slice(0, 6).map(Number);
              break;
            }
          }
          if (result.stats) break;
        }
      }

      // Move count
      let moveCount = 0;
      for (const table of tables) {
        const headerText = table.querySelector("tr")?.textContent ?? "";
        if (!headerText.includes("威力") || !headerText.includes("命中")) continue;
        const rows = table.querySelectorAll('a[href*="/ch/waza/"]');
        moveCount += rows.length;
      }
      result.moveCount = moveCount;

      // Height/weight
      const hm = body.match(/高さ([\d.]+)m/);
      const wm = body.match(/重さ([\d.]+)kg/);
      result.height = hm ? parseFloat(hm[1]) : null;
      result.weight = wm ? parseFloat(wm[1]) : null;

      return result;
    });

    console.log(JSON.stringify(data, null, 2));
  }

  await browser.close();
}

main().catch(console.error);
