import { create } from "zustand";

interface UIState {
  selectModalOpen: boolean;
  activeSlotIndex: number | null;
  detailPokemonId: number | null;
  detailSlotIndex: number | null;
  openSelectModal: (slotIndex: number) => void;
  closeSelectModal: () => void;
  openDetail: (pokemonId: number, slotIndex: number) => void;
  closeDetail: () => void;
}

export const useUIStore = create<UIState>()((set) => ({
  selectModalOpen: false,
  activeSlotIndex: null,
  detailPokemonId: null,
  detailSlotIndex: null,

  openSelectModal: (slotIndex) =>
    set({ selectModalOpen: true, activeSlotIndex: slotIndex }),

  closeSelectModal: () =>
    set({ selectModalOpen: false, activeSlotIndex: null }),

  openDetail: (pokemonId, slotIndex) =>
    set({ detailPokemonId: pokemonId, detailSlotIndex: slotIndex }),

  closeDetail: () =>
    set({ detailPokemonId: null, detailSlotIndex: null }),
}));
