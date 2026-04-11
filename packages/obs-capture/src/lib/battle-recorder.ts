import { readFile, writeFile } from "fs/promises";
import path from "path";

export interface BattleRecord {
  id: string;
  timestamp: string;
  result: "win" | "lose";
  playerTeam: string[]; // Pokemon names detected
  opponentTeam: string[]; // Pokemon names detected
  playerSelection: string[]; // 3-4 Pokemon selected
  opponentSelection: string[]; // 3-4 Pokemon detected
}

const RECORDS_FILE = "battle-records.json";

export class BattleRecorder {
  private records: BattleRecord[] = [];
  private recordsPath: string;

  constructor(dataDir = ".") {
    this.recordsPath = path.join(dataDir, RECORDS_FILE);
  }

  async load(): Promise<void> {
    try {
      const data = await readFile(this.recordsPath, "utf-8");
      const parsed: unknown = JSON.parse(data);
      this.records = Array.isArray(parsed) ? (parsed satisfies BattleRecord[]) : [];
      console.log(`Loaded ${this.records.length} battle records`);
    } catch {
      this.records = [];
    }
  }

  async record(
    battle: Omit<BattleRecord, "id" | "timestamp">
  ): Promise<BattleRecord> {
    const record: BattleRecord = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...battle,
    };

    this.records.push(record);
    await this.save();

    console.log(`\n=== Battle Recorded ===`);
    console.log(`Result: ${record.result.toUpperCase()}`);
    console.log(
      `Player team: ${record.playerTeam.join(", ") || "unknown"}`
    );
    console.log(
      `Opponent team: ${record.opponentTeam.join(", ") || "unknown"}`
    );
    console.log(
      `Player selection: ${record.playerSelection.join(", ") || "unknown"}`
    );
    console.log(`========================\n`);

    return record;
  }

  getStats(): {
    total: number;
    wins: number;
    losses: number;
    winRate: string;
  } {
    const wins = this.records.filter((r) => r.result === "win").length;
    const losses = this.records.filter((r) => r.result === "lose").length;
    const total = wins + losses;
    return {
      total,
      wins,
      losses,
      winRate: total > 0 ? `${((wins / total) * 100).toFixed(1)}%` : "N/A",
    };
  }

  getRecords(): BattleRecord[] {
    return [...this.records];
  }

  private async save(): Promise<void> {
    await writeFile(this.recordsPath, JSON.stringify(this.records, null, 2));
  }
}
