import { useCallback } from "react";
import { TeamSlot } from "@/components/team-slot";
import { PokemonSelectModal } from "@/components/pokemon-select-modal";
import { PokemonDetailPanel } from "@/components/pokemon-detail-panel";
import { TeamAnalysis } from "@/components/team-analysis";
import { useTeamStore } from "@/stores/team-store";
import { useUIStore } from "@/stores/ui-store";
import { DEFAULT_EVS } from "@pokemon-champions/shared";
import type { Pokemon, TeamSlotData } from "@pokemon-champions/shared";

export function TeamBuilderPage() {
  const team = useTeamStore((s) => s.team);
  const setSlot = useTeamStore((s) => s.setSlot);
  const removeSlot = useTeamStore((s) => s.removeSlot);

  const selectModalOpen = useUIStore((s) => s.selectModalOpen);
  const activeSlotIndex = useUIStore((s) => s.activeSlotIndex);
  const detailSlotIndex = useUIStore((s) => s.detailSlotIndex);
  const openSelectModal = useUIStore((s) => s.openSelectModal);
  const closeSelectModal = useUIStore((s) => s.closeSelectModal);
  const openDetail = useUIStore((s) => s.openDetail);
  const closeDetail = useUIStore((s) => s.closeDetail);

  // Handle clicking a slot
  const handleSlotClick = useCallback(
    (index: number) => {
      if (team[index].pokemon) {
        // Filled slot -> open detail panel
        const pokemonId = team[index].pokemon?.id;
        if (pokemonId != null) {
          openDetail(pokemonId, index);
        }
      } else {
        // Empty slot -> open select modal
        openSelectModal(index);
      }
    },
    [team, openDetail, openSelectModal]
  );

  // Handle removing a pokemon from a slot
  const handleRemove = useCallback(
    (index: number) => {
      removeSlot(index);
    },
    [removeSlot]
  );

  // Handle selecting a pokemon from the modal
  const handleSelect = useCallback(
    (pokemon: Pokemon) => {
      if (activeSlotIndex === null) return;
      setSlot(activeSlotIndex, {
        pokemon: {
          ...pokemon,
          ability1: null,
          ability2: null,
          hiddenAbility: null,
          height: null,
          weight: null,
          moves: [],
          megaForm: null,
          megaForms: [],
        },
        moves: [null, null, null, null],
        item: null,
        ability: null,
        evs: { ...DEFAULT_EVS },
        nature: "まじめ",
      });
      closeSelectModal();
      // Open detail panel for the newly selected pokemon
      openDetail(pokemon.id, activeSlotIndex);
    },
    [activeSlotIndex, setSlot, closeSelectModal, openDetail]
  );

  // Handle updating a slot from the detail panel
  const handleSlotUpdate = useCallback(
    (updatedSlot: TeamSlotData) => {
      if (detailSlotIndex === null) return;
      setSlot(detailSlotIndex, updatedSlot);
    },
    [detailSlotIndex, setSlot]
  );

  const filledCount = team.filter((s) => s.pokemon !== null).length;

  return (
    <div className="space-y-8">
      {/* Sub-header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-100">チーム構築</h2>
        <span className="text-sm text-slate-400">{filledCount}/6</span>
      </div>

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

      {/* Pokemon select modal */}
      <PokemonSelectModal
        isOpen={selectModalOpen}
        onClose={closeSelectModal}
        onSelect={handleSelect}
      />

      {/* Pokemon detail panel */}
      {detailSlotIndex !== null && team[detailSlotIndex].pokemon && (
        <PokemonDetailPanel
          pokemonId={team[detailSlotIndex].pokemon?.id ?? null}
          slot={team[detailSlotIndex]}
          onUpdate={handleSlotUpdate}
          onClose={closeDetail}
        />
      )}
    </div>
  );
}
