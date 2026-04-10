"use client";

import { useState, useEffect, useCallback } from "react";
import { TeamSlot } from "@/components/team-slot";
import { PokemonSelectModal } from "@/components/pokemon-select-modal";
import { PokemonDetailPanel } from "@/components/pokemon-detail-panel";
import { TeamAnalysis } from "@/components/team-analysis";
import type { TeamSlotData, Pokemon } from "@/lib/types";

const STORAGE_KEY = "pokemon-champions-team";

// Create an empty team slot
function emptySlot(): TeamSlotData {
  return {
    pokemon: null,
    moves: [null, null, null, null],
    item: null,
    ability: null,
  };
}

// Create default team of 6 empty slots
function createDefaultTeam(): TeamSlotData[] {
  return Array.from({ length: 6 }, () => emptySlot());
}

// Load team from localStorage
function loadTeam(): TeamSlotData[] {
  if (typeof window === "undefined") return createDefaultTeam();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length === 6) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }
  return createDefaultTeam();
}

export default function Home() {
  const [team, setTeam] = useState<TeamSlotData[]>(createDefaultTeam);
  const [isHydrated, setIsHydrated] = useState(false);
  const [selectModalOpen, setSelectModalOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [detailSlot, setDetailSlot] = useState<number | null>(null);

  // Hydrate from localStorage on mount
  useEffect(() => {
    setTeam(loadTeam());
    setIsHydrated(true);
  }, []);

  // Persist to localStorage on team change
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(team));
    } catch {
      // Ignore quota errors
    }
  }, [team, isHydrated]);

  // Handle clicking an empty slot (opens select modal)
  const handleSlotClick = useCallback(
    (index: number) => {
      if (team[index].pokemon) {
        // Filled slot -> open detail panel
        setDetailSlot(index);
      } else {
        // Empty slot -> open select modal
        setActiveSlot(index);
        setSelectModalOpen(true);
      }
    },
    [team]
  );

  // Handle removing a pokemon from a slot
  const handleRemove = useCallback((index: number) => {
    setTeam((prev) => {
      const next = [...prev];
      next[index] = emptySlot();
      return next;
    });
  }, []);

  // Handle selecting a pokemon from the modal
  const handleSelect = useCallback(
    (pokemon: Pokemon) => {
      if (activeSlot === null) return;
      setTeam((prev) => {
        const next = [...prev];
        next[activeSlot] = {
          // Set basic pokemon info; detail will be fetched in detail panel
          pokemon: {
            ...pokemon,
            ability1: null,
            ability2: null,
            hiddenAbility: null,
            height: null,
            weight: null,
            moves: [],
            megaForm: null,
          },
          moves: [null, null, null, null],
          item: null,
          ability: null,
        };
        return next;
      });
      setSelectModalOpen(false);
      // Open detail panel for the newly selected pokemon
      setDetailSlot(activeSlot);
      setActiveSlot(null);
    },
    [activeSlot]
  );

  // Handle updating a slot from the detail panel
  const handleSlotUpdate = useCallback(
    (updatedSlot: TeamSlotData) => {
      if (detailSlot === null) return;
      setTeam((prev) => {
        const next = [...prev];
        next[detailSlot] = updatedSlot;
        return next;
      });
    },
    [detailSlot]
  );

  const filledCount = team.filter((s) => s.pokemon !== null).length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0f172a] to-[#1e293b]">
      {/* Header */}
      <header className="border-b border-slate-700/50 bg-slate-900/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Pokemon Champions チーム構築
          </h1>
          <span className="text-sm text-slate-400">
            {filledCount}/6
          </span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Team grid */}
        <section>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {team.map((slot, i) => (
              <TeamSlot
                key={i}
                slot={slot}
                index={i}
                onClick={() => handleSlotClick(i)}
                onRemove={() => handleRemove(i)}
              />
            ))}
          </div>
        </section>

        {/* Team analysis */}
        <section>
          <TeamAnalysis team={team} />
        </section>
      </main>

      {/* Pokemon select modal */}
      <PokemonSelectModal
        isOpen={selectModalOpen}
        onClose={() => {
          setSelectModalOpen(false);
          setActiveSlot(null);
        }}
        onSelect={handleSelect}
      />

      {/* Pokemon detail panel */}
      {detailSlot !== null && team[detailSlot].pokemon && (
        <PokemonDetailPanel
          pokemonId={team[detailSlot].pokemon?.id ?? null}
          slot={team[detailSlot]}
          onUpdate={handleSlotUpdate}
          onClose={() => setDetailSlot(null)}
        />
      )}
    </div>
  );
}
