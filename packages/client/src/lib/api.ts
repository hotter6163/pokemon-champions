import type {
  Pokemon,
  PokemonDetail,
  Item,
  TeamSlotData,
} from "@pokemon-champions/shared";

// -------------------------------------------------------
// Inline types for party / damage features.
// These will be moved to @pokemon-champions/shared once
// the server-side schema is finalized.
// -------------------------------------------------------

export interface PartyVersion {
  id: number;
  partyId: number;
  versionNumber: number;
  message: string | null;
  snapshot: TeamSlotData[];
  createdAt: string;
}

export interface PartyWithVersion {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  currentVersion: PartyVersion;
  snapshot: TeamSlotData[]; // Derived from currentVersion.snapshot
}

export interface Party {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  latestVersion: number;
  snapshot: TeamSlotData[];
}

export interface DamageInput {
  attackerId: number;
  defenderId: number;
  moveId: number;
  attackerLevel?: number;
  defenderLevel?: number;
  attackerItem?: string;
  defenderItem?: string;
  attackerAbility?: string;
  defenderAbility?: string;
}

export interface DamageResult {
  minDamage: number;
  maxDamage: number;
  minPercent: number;
  maxPercent: number;
  modifiers: { name: string; value: number }[];
}

export interface DamageHistoryEntry {
  id: number;
  input: DamageInput;
  result: DamageResult;
  createdAt: string;
}

export interface TypeEffectivenessEntry {
  attackingType: { name: string; nameJa: string };
  defendingType: { name: string; nameJa: string };
  multiplier: number;
}

// -------------------------------------------------------
// Fetch helpers
// -------------------------------------------------------

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  const data: unknown = await res.json();
  return data as never;
}

// --- Pokemon ---

export async function fetchPokemonList(params?: {
  search?: string;
  type?: string;
}): Promise<Pokemon[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.type) qs.set("type", params.type);
  const query = qs.toString();
  return request<Pokemon[]>(`/api/pokemon${query ? `?${query}` : ""}`);
}

export async function fetchPokemonDetail(id: number): Promise<PokemonDetail> {
  return request<PokemonDetail>(`/api/pokemon/${id}`);
}

// --- Items ---

export async function fetchItems(category?: string): Promise<Item[]> {
  const qs = category ? `?category=${encodeURIComponent(category)}` : "";
  return request<Item[]>(`/api/items${qs}`);
}

// --- Types ---

export async function fetchTypeEffectiveness(): Promise<
  TypeEffectivenessEntry[]
> {
  return request<TypeEffectivenessEntry[]>("/api/types/effectiveness");
}

// --- Parties ---

export async function fetchParties(): Promise<Party[]> {
  return request<Party[]>("/api/parties");
}

export async function createParty(
  name: string,
  snapshot: TeamSlotData[]
): Promise<Party> {
  return request<Party>("/api/parties", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, snapshot }),
  });
}

export async function fetchParty(id: number): Promise<PartyWithVersion> {
  const raw = await request<{ id: number; name: string; createdAt: string; updatedAt: string; currentVersion: PartyVersion }>(`/api/parties/${id}`);
  return {
    ...raw,
    currentVersion: raw.currentVersion,
    snapshot: raw.currentVersion?.snapshot ?? [],
  };
}

export async function savePartyVersion(
  id: number,
  snapshot: TeamSlotData[],
  message?: string
): Promise<void> {
  await request<unknown>(`/api/parties/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ snapshot, message }),
  });
}

export async function fetchPartyHistory(id: number): Promise<PartyVersion[]> {
  return request<PartyVersion[]>(`/api/parties/${id}/history`);
}

export async function fetchPartyVersion(
  id: number,
  vn: number
): Promise<PartyVersion> {
  return request<PartyVersion>(`/api/parties/${id}/versions/${vn}`);
}

export async function revertPartyVersion(
  id: number,
  vn: number
): Promise<void> {
  await request<unknown>(`/api/parties/${id}/revert/${vn}`, {
    method: "POST",
  });
}

export async function deleteParty(id: number): Promise<void> {
  await request<unknown>(`/api/parties/${id}`, { method: "DELETE" });
}

// --- Damage ---

export async function calculateDamage(
  input: DamageInput
): Promise<DamageResult> {
  return request<DamageResult>("/api/damage/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function fetchDamageHistory(): Promise<DamageHistoryEntry[]> {
  return request<DamageHistoryEntry[]>("/api/damage/history");
}
