import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  // Test 1: Pokemon list page
  console.log("=== Test 1: Pokemon list page ===");
  try {
    await page.goto("https://yakkun.com/ch/zukan/#mode=has_data", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    console.log("Status: OK");
    console.log("Title:", await page.title());

    // Check for Pokemon links
    const links = await page.$$eval(
      'a[href*="/ch/zukan/n"]',
      (els) =>
        els.slice(0, 10).map((el) => ({
          text: el.textContent?.trim(),
          href: el.getAttribute("href"),
        }))
    );
    console.log(`Found ${links.length} Pokemon links (showing first 10):`);
    for (const l of links) {
      console.log(`  ${l.text} -> ${l.href}`);
    }
  } catch (err) {
    console.error("Failed:", err instanceof Error ? err.message : err);
  }

  // Test 2: Individual Pokemon page (Gengar mega)
  console.log("\n=== Test 2: Individual Pokemon page (Gengar Mega) ===");
  try {
    await page.goto("https://yakkun.com/ch/zukan/n94m", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    console.log("Status: OK");
    console.log("Title:", await page.title());

    // Extract some data
    const bodyText = await page.textContent("body");
    if (bodyText) {
      // Check for base stats pattern
      const hasStats =
        bodyText.includes("HP") &&
        bodyText.includes("こうげき") &&
        bodyText.includes("とくこう");
      console.log("Has stats:", hasStats);

      // Check for moves
      const hasMoves = bodyText.includes("おぼえるわざ") || bodyText.includes("覚えるわざ");
      console.log("Has moves:", hasMoves);

      // Check for abilities
      const hasAbilities = bodyText.includes("とくせい") || bodyText.includes("特性");
      console.log("Has abilities:", hasAbilities);

      // Try to extract type info
      const typeSection = bodyText.match(/タイプ[：:]\s*(\S+)/);
      if (typeSection) console.log("Type info:", typeSection[1]);
    }

    // Try to get structured data
    const stats = await page.$$eval("table", (tables) => {
      for (const table of tables) {
        const text = table.textContent ?? "";
        if (text.includes("HP") && text.includes("こうげき")) {
          return table.outerHTML.slice(0, 500);
        }
      }
      return null;
    });
    if (stats) {
      console.log("Stats table found (preview):", stats.slice(0, 300));
    }
  } catch (err) {
    console.error("Failed:", err instanceof Error ? err.message : err);
  }

  // Test 3: Items page
  console.log("\n=== Test 3: Items page ===");
  try {
    await page.goto("https://yakkun.com/ch/item.htm", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    console.log("Status: OK");
    console.log("Title:", await page.title());

    const itemLinks = await page.$$eval(
      'a[href*="item"]',
      (els) =>
        els.slice(0, 10).map((el) => ({
          text: el.textContent?.trim(),
          href: el.getAttribute("href"),
        }))
    );
    console.log(`Found ${itemLinks.length} item links (showing first 10):`);
    for (const l of itemLinks) {
      console.log(`  ${l.text} -> ${l.href}`);
    }
  } catch (err) {
    console.error("Failed:", err instanceof Error ? err.message : err);
  }

  await browser.close();
  console.log("\nDone!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
