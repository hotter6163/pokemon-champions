import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  await page.goto("https://yakkun.com/ch/zukan/n3", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);

  const result: any = await page.evaluate(`
    (() => {
      var moves = [];
      var pastMoves = [];
      var pastMoveEl = document.getElementById("past_move");

      document.querySelectorAll("tr.move_main_row").forEach(function(mainRow) {
        var nameEl = mainRow.querySelector(".move_name a");
        var name = nameEl ? nameEl.textContent.trim() : "";
        if (!name) return;

        if (pastMoveEl && (pastMoveEl.compareDocumentPosition(mainRow) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          pastMoves.push(name);
        } else {
          moves.push(name);
        }
      });

      return { available: moves.length, confiscated: pastMoves.length, availableMoves: moves, confiscatedMoves: pastMoves };
    })()
  `);

  console.log(`Available: ${result.available}, Confiscated: ${result.confiscated}`);
  console.log(`\nAvailable moves:\n${result.availableMoves.join(", ")}`);
  console.log(`\nConfiscated moves:\n${result.confiscatedMoves.join(", ")}`);

  await browser.close();
}

main().catch(console.error);
