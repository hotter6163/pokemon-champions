import { OBSClient } from "./lib/obs-client";
import { ScreenDetector, type ScreenType } from "./lib/screen-detector";
import { PokemonMatcher } from "./lib/pokemon-matcher";
import { BattleRecorder } from "./lib/battle-recorder";
import sharp from "sharp";
import path from "path";
import { writeFile, mkdir } from "fs/promises";

const CAPTURE_INTERVAL_MS = 2000;
const SCREENSHOT_DIR = "screenshots";

interface CaptureState {
  lastScreen: ScreenType;
  selectionDetected: boolean;
  playerTeam: string[];
  opponentTeam: string[];
}

async function main() {
  const isTest = process.argv.includes("--test");
  const obsUrl = process.env.OBS_WS_URL ?? "ws://localhost:4455";
  const obsPassword = process.env.OBS_WS_PASSWORD;
  const sourceName = process.env.OBS_SOURCE_NAME;

  console.log("Pokemon Champions OBS Capture PoC");
  console.log("==================================");

  const obsClient = new OBSClient();
  const detector = new ScreenDetector();
  const matcher = new PokemonMatcher();
  const recorder = new BattleRecorder();

  // Load templates
  const templateDir = path.join(path.dirname(new URL(import.meta.url).pathname), "templates");
  await matcher.loadTemplates(templateDir);
  await recorder.load();

  // Print current stats
  const stats = recorder.getStats();
  console.log(
    `Battle records: ${stats.total} (W:${stats.wins} L:${stats.losses} Rate:${stats.winRate})`
  );

  if (isTest) {
    console.log("\n--test mode: will capture one screenshot and analyze it");
  }

  // Connect to OBS
  try {
    await obsClient.connect(obsUrl, obsPassword);
  } catch (err) {
    console.error("Failed to connect to OBS WebSocket.");
    console.error("Make sure OBS is running with WebSocket server enabled.");
    console.error(`URL: ${obsUrl}`);
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }

  // List available sources
  const sources = await obsClient.listSources();
  console.log(`Available sources: ${sources.join(", ")}`);

  // Ensure screenshot directory exists
  await mkdir(SCREENSHOT_DIR, { recursive: true });

  const state: CaptureState = {
    lastScreen: "unknown",
    selectionDetected: false,
    playerTeam: [],
    opponentTeam: [],
  };

  // Capture loop
  const captureOnce = async () => {
    try {
      const screenshot = await obsClient.captureScreenshot(sourceName);
      const detection = await detector.detect(screenshot);

      if (detection.type !== state.lastScreen) {
        console.log(
          `Screen: ${detection.type} (confidence: ${(detection.confidence * 100).toFixed(0)}%)`
        );
      }

      // Selection screen detected -> try to identify Pokemon
      if (detection.type === "selection" && !state.selectionDetected) {
        console.log("Selection screen detected! Analyzing...");

        // Save screenshot for debugging
        const filename = `selection_${Date.now()}.png`;
        await writeFile(path.join(SCREENSHOT_DIR, filename), screenshot);
        console.log(`Saved: ${filename}`);

        // Extract and match Pokemon
        const regions = detector.getSelectionRegions();

        const playerTeam: string[] = [];
        for (const region of regions.player) {
          const cropped = await sharp(screenshot)
            .extract({
              left: region.x,
              top: region.y,
              width: region.width,
              height: region.height,
            })
            .toBuffer();
          const match = await matcher.match(cropped);
          if (match) playerTeam.push(match.name);
        }

        const opponentTeam: string[] = [];
        for (const region of regions.opponent) {
          const cropped = await sharp(screenshot)
            .extract({
              left: region.x,
              top: region.y,
              width: region.width,
              height: region.height,
            })
            .toBuffer();
          const match = await matcher.match(cropped);
          if (match) opponentTeam.push(match.name);
        }

        state.playerTeam = playerTeam;
        state.opponentTeam = opponentTeam;
        state.selectionDetected = true;

        if (playerTeam.length > 0 || opponentTeam.length > 0) {
          console.log(
            `Player team: ${playerTeam.join(", ") || "(no matches)"}`
          );
          console.log(
            `Opponent team: ${opponentTeam.join(", ") || "(no matches)"}`
          );
        } else {
          console.log(
            "No Pokemon matched (add template images to templates/)"
          );
        }
      }

      // Result screen detected -> record battle
      if (
        (detection.type === "result_win" ||
          detection.type === "result_lose") &&
        state.selectionDetected
      ) {
        const result = detection.type === "result_win" ? "win" : "lose";
        console.log(`Battle result: ${result.toUpperCase()}`);

        // Save result screenshot
        const filename = `result_${result}_${Date.now()}.png`;
        await writeFile(path.join(SCREENSHOT_DIR, filename), screenshot);

        await recorder.record({
          result,
          playerTeam: state.playerTeam,
          opponentTeam: state.opponentTeam,
          playerSelection: [],
          opponentSelection: [],
        });

        // Reset state for next battle
        state.selectionDetected = false;
        state.playerTeam = [];
        state.opponentTeam = [];

        // Print updated stats
        const newStats = recorder.getStats();
        console.log(
          `Stats: W:${newStats.wins} L:${newStats.losses} (${newStats.winRate})`
        );
      }

      state.lastScreen = detection.type;
    } catch (err) {
      console.error(
        "Capture error:",
        err instanceof Error ? err.message : err
      );
    }
  };

  if (isTest) {
    await captureOnce();
    await obsClient.disconnect();
    console.log("Test complete.");
    process.exit(0);
  }

  console.log(`\nCapture loop started (interval: ${CAPTURE_INTERVAL_MS}ms)`);
  console.log("Press Ctrl+C to stop\n");

  const interval = setInterval(captureOnce, CAPTURE_INTERVAL_MS);

  process.on("SIGINT", async () => {
    console.log("\nStopping...");
    clearInterval(interval);
    await obsClient.disconnect();
    const finalStats = recorder.getStats();
    console.log(
      `Final stats: ${finalStats.total} battles, ${finalStats.winRate} win rate`
    );
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
