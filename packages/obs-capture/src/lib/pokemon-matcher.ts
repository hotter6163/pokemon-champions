import sharp from "sharp";
import { readdir, readFile } from "fs/promises";
import path from "path";

interface MatchResult {
  pokemonId: number;
  name: string;
  confidence: number;
}

interface TemplateEntry {
  id: number;
  data: Buffer;
  width: number;
  height: number;
}

export class PokemonMatcher {
  private templates: Map<string, TemplateEntry> = new Map();

  // Load template images from templates directory
  // Expected format: {nationalDexNumber}_{name}.png
  async loadTemplates(templateDir: string): Promise<void> {
    try {
      const files = await readdir(templateDir);
      const pngFiles = files.filter((f) => f.endsWith(".png"));

      for (const file of pngFiles) {
        const fileMatch = file.match(/^(\d+)_(.+)\.png$/);
        if (!fileMatch) continue;

        const id = parseInt(fileMatch[1], 10);
        const name = fileMatch[2];
        const filePath = path.join(templateDir, file);
        const fileBuffer = await readFile(filePath);

        // Resize template to standard size for comparison
        const resized = await sharp(fileBuffer)
          .resize(64, 64, {
            fit: "contain",
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .raw()
          .toBuffer();

        const metadata = await sharp(fileBuffer).resize(64, 64).metadata();
        this.templates.set(name, {
          id,
          data: resized,
          width: metadata.width ?? 64,
          height: metadata.height ?? 64,
        });
      }

      console.log(`Loaded ${this.templates.size} Pokemon templates`);
    } catch {
      console.warn(
        "No templates loaded. Place Pokemon icon PNGs in templates/ directory."
      );
      console.warn(
        "Format: {dexNumber}_{name}.png (e.g., 003_venusaur.png)"
      );
    }
  }

  // Match a cropped region against templates
  // Returns best match with confidence score
  async match(croppedRegion: Buffer): Promise<MatchResult | null> {
    if (this.templates.size === 0) return null;

    // Resize the cropped region to match template size
    const normalized = await sharp(croppedRegion)
      .resize(64, 64, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .raw()
      .toBuffer();

    let bestMatch: MatchResult | null = null;
    let bestScore = -1;

    for (const [name, template] of this.templates) {
      const score = this.compareBuffers(normalized, template.data);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = { pokemonId: template.id, name, confidence: score };
      }
    }

    // Only return if confidence is above threshold
    if (bestMatch && bestMatch.confidence > 0.6) {
      return bestMatch;
    }

    return null;
  }

  // Simple pixel-by-pixel comparison (normalized cross-correlation)
  private compareBuffers(a: Buffer, b: Buffer): number {
    if (a.length !== b.length) return 0;

    let sumAB = 0;
    let sumAA = 0;
    let sumBB = 0;
    const len = Math.min(a.length, b.length);

    for (let i = 0; i < len; i++) {
      const va = a[i] / 255;
      const vb = b[i] / 255;
      sumAB += va * vb;
      sumAA += va * va;
      sumBB += vb * vb;
    }

    const denominator = Math.sqrt(sumAA * sumBB);
    if (denominator === 0) return 0;

    return sumAB / denominator;
  }
}
