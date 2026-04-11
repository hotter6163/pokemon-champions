import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_EVS } from "@pokemon-champions/shared";
import type { TeamSlotData } from "@pokemon-champions/shared";

// Create an empty team slot
function emptySlot(): TeamSlotData {
  return {
    pokemon: null,
    moves: [null, null, null, null],
    item: null,
    ability: null,
    evs: { ...DEFAULT_EVS },
    nature: "まじめ",
  };
}

// Create default team of 6 empty slots
function createDefaultTeam(): TeamSlotData[] {
  return Array.from({ length: 6 }, () => emptySlot());
}

interface TeamState {
  team: TeamSlotData[];
  setSlot: (index: number, data: TeamSlotData) => void;
  removeSlot: (index: number) => void;
  updateSlot: (index: number, data: Partial<TeamSlotData>) => void;
  setTeam: (team: TeamSlotData[]) => void;
  resetTeam: () => void;
}

export const useTeamStore = create<TeamState>()(
  persist(
    (set) => ({
      team: createDefaultTeam(),

      setSlot: (index, data) =>
        set((state) => {
          const next = [...state.team];
          next[index] = data;
          return { team: next };
        }),

      removeSlot: (index) =>
        set((state) => {
          const next = [...state.team];
          next[index] = emptySlot();
          return { team: next };
        }),

      updateSlot: (index, data) =>
        set((state) => {
          const next = [...state.team];
          next[index] = { ...next[index], ...data };
          return { team: next };
        }),

      setTeam: (team) => set({ team }),

      resetTeam: () => set({ team: createDefaultTeam() }),
    }),
    {
      name: "pokemon-champions-team",
    }
  )
);
