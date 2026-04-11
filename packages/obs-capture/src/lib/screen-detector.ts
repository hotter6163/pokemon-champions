import sharp from "sharp";

export type ScreenType = "selection" | "result_win" | "result_lose" | "unknown";

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

// These coordinates and colors need to be calibrated for Pokemon Champions
// For now, define approximate regions based on typical Pokemon battle UI
const SELECTION_SCREEN_INDICATORS = {
  // Background color at specific positions that identify the selection screen
  // These will need calibration with actual screenshots
  samples: [
    { x: 960, y: 100 }, // Top center - usually has the "select your pokemon" header
  ],
  // The selection screen typically has a dark blue/purple background
  colorRange: {
    rMin: 20,
    rMax: 80,
    gMin: 20,
    gMax: 80,
    bMin: 80,
    bMax: 180,
  },
};

const RESULT_SCREEN_REGION = {
  // Region where WIN/LOSE text appears (center of screen)
  x: 760,
  y: 400,
  width: 400,
  height: 200,
};

export class ScreenDetector {
  // Detect which screen type from a screenshot buffer
  async detect(
    screenshot: Buffer
  ): Promise<{ type: ScreenType; confidence: number }> {
    const image = sharp(screenshot);
    const metadata = await image.metadata();
    const width = metadata.width ?? 1920;

    // Extract raw pixel data
    const { data } = await image.raw().toBuffer({ resolveWithObject: true });

    // Check for selection screen by sampling pixels
    const selectionConfidence = this.checkSelectionScreen(data, width);
    if (selectionConfidence > 0) {
      return { type: "selection", confidence: selectionConfidence };
    }

    // Check for result screen by analyzing the center region
    const resultType = await this.checkResultScreen(screenshot);
    if (resultType) {
      return { type: resultType, confidence: 0.7 };
    }

    return { type: "unknown", confidence: 1.0 };
  }

  private checkSelectionScreen(data: Buffer, width: number): number {
    const { samples, colorRange } = SELECTION_SCREEN_INDICATORS;
    let matchCount = 0;

    for (const sample of samples) {
      const idx = (sample.y * width + sample.x) * 3; // RGB channels
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      if (
        r >= colorRange.rMin &&
        r <= colorRange.rMax &&
        g >= colorRange.gMin &&
        g <= colorRange.gMax &&
        b >= colorRange.bMin &&
        b <= colorRange.bMax
      ) {
        matchCount++;
      }
    }

    return matchCount / samples.length;
  }

  private async checkResultScreen(
    screenshot: Buffer
  ): Promise<"result_win" | "result_lose" | null> {
    // Extract the result region and check average brightness/color
    // WIN screen typically has bright/gold colors, LOSE has darker/blue colors
    const region = RESULT_SCREEN_REGION;
    const cropped = await sharp(screenshot)
      .extract({
        left: region.x,
        top: region.y,
        width: region.width,
        height: region.height,
      })
      .raw()
      .toBuffer();

    // Calculate average color of the region
    let totalR = 0;
    let totalG = 0;
    let totalB = 0;
    const pixelCount = region.width * region.height;

    for (let i = 0; i < cropped.length; i += 3) {
      totalR += cropped[i];
      totalG += cropped[i + 1];
      totalB += cropped[i + 2];
    }

    const avgR = totalR / pixelCount;
    const avgG = totalG / pixelCount;
    const avgB = totalB / pixelCount;

    // Brightness threshold to detect result screen (needs calibration)
    const brightness = (avgR + avgG + avgB) / 3;

    if (brightness > 150) {
      // Bright = likely result screen visible
      // Gold/warm = WIN, Blue/cool = LOSE
      if (avgR > avgB && avgG > avgB) {
        return "result_win";
      }
      if (avgB > avgR) {
        return "result_lose";
      }
    }

    return null;
  }

  // Get the Pokemon icon regions from a selection screen
  getSelectionRegions(): { player: Region[]; opponent: Region[] } {
    // Pokemon Champions selection screen layout (1920x1080):
    // Player's 6 Pokemon: left side, roughly 3 rows x 2 columns
    // Opponent's 6 Pokemon: right side, roughly 3 rows x 2 columns
    // These coordinates need calibration with actual game screenshots
    const iconSize = 80;

    const playerRegions: Region[] = [];
    const opponentRegions: Region[] = [];

    // Player side (left) - approximate positions
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        playerRegions.push({
          x: 200 + col * 120,
          y: 300 + row * 120,
          width: iconSize,
          height: iconSize,
        });
      }
    }

    // Opponent side (right) - approximate positions
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        opponentRegions.push({
          x: 1520 + col * 120,
          y: 300 + row * 120,
          width: iconSize,
          height: iconSize,
        });
      }
    }

    return { player: playerRegions, opponent: opponentRegions };
  }
}
