import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router";
import { TeamSlot } from "@/components/team-slot";
import { PokemonSelectModal } from "@/components/pokemon-select-modal";
import { PokemonDetailPanel } from "@/components/pokemon-detail-panel";
import { useTeamStore } from "@/stores/team-store";
import { useUIStore } from "@/stores/ui-store";
import {
  fetchParty,
  savePartyVersion,
  fetchPartyHistory,
  revertPartyVersion,
} from "@/lib/api";
import type { PartyWithVersion, PartyVersion } from "@/lib/api";
import { DEFAULT_EVS } from "@pokemon-champions/shared";
import type { Pokemon, TeamSlotData } from "@pokemon-champions/shared";

export function PartyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const partyId = id ? parseInt(id, 10) : null;

  const team = useTeamStore((s) => s.team);
  const setTeam = useTeamStore((s) => s.setTeam);
  const setSlot = useTeamStore((s) => s.setSlot);
  const removeSlot = useTeamStore((s) => s.removeSlot);

  const selectModalOpen = useUIStore((s) => s.selectModalOpen);
  const activeSlotIndex = useUIStore((s) => s.activeSlotIndex);
  const detailSlotIndex = useUIStore((s) => s.detailSlotIndex);
  const openSelectModal = useUIStore((s) => s.openSelectModal);
  const closeSelectModal = useUIStore((s) => s.closeSelectModal);
  const openDetail = useUIStore((s) => s.openDetail);
  const closeDetail = useUIStore((s) => s.closeDetail);

  const [party, setParty] = useState<PartyWithVersion | null>(null);
  const [history, setHistory] = useState<PartyVersion[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load party data
  useEffect(() => {
    if (partyId === null || isNaN(partyId)) return;

    setLoading(true);
    fetchParty(partyId)
      .then((data) => {
        setParty(data);
        // Load latest snapshot into team store
        if (data.snapshot.length > 0) {
          setTeam(data.snapshot);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
        navigate("/parties");
      });
  }, [partyId, setTeam, navigate]);

  // Load history when panel opens
  useEffect(() => {
    if (!showHistory || partyId === null || isNaN(partyId)) return;

    fetchPartyHistory(partyId)
      .then((data) => setHistory(data))
      .catch(() => {});
  }, [showHistory, partyId]);

  // Save current team as new version
  const handleSave = useCallback(async () => {
    if (partyId === null || isNaN(partyId)) return;
    setSaving(true);
    try {
      await savePartyVersion(partyId, team, saveMessage || undefined);
      setSaveMessage("");
      // Reload party
      const updated = await fetchParty(partyId);
      setParty(updated);
      // Refresh history if visible
      if (showHistory) {
        const hist = await fetchPartyHistory(partyId);
        setHistory(hist);
      }
    } catch {
      // Error handling can be added later
    } finally {
      setSaving(false);
    }
  }, [partyId, team, saveMessage, showHistory]);

  // Revert to a specific version
  const handleRevert = useCallback(
    async (vn: number) => {
      if (partyId === null || isNaN(partyId)) return;
      if (!window.confirm(`バージョン ${vn} に復元しますか?`)) return;
      try {
        await revertPartyVersion(partyId, vn);
        const updated = await fetchParty(partyId);
        setParty(updated);
        if (updated.snapshot.length > 0) {
          setTeam(updated.snapshot);
        }
        const hist = await fetchPartyHistory(partyId);
        setHistory(hist);
      } catch {
        // Error handling can be added later
      }
    },
    [partyId, setTeam]
  );

  // Load a version's snapshot as preview
  const handlePreviewVersion = useCallback(
    (version: PartyVersion) => {
      if (version.snapshot.length > 0) {
        setTeam(version.snapshot);
      }
    },
    [setTeam]
  );

  const handleSlotClick = useCallback(
    (index: number) => {
      if (team[index].pokemon) {
        const pokemonId = team[index].pokemon?.id;
        if (pokemonId != null) {
          openDetail(pokemonId, index);
        }
      } else {
        openSelectModal(index);
      }
    },
    [team, openDetail, openSelectModal]
  );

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
      openDetail(pokemon.id, activeSlotIndex);
    },
    [activeSlotIndex, setSlot, closeSelectModal, openDetail]
  );

  const handleSlotUpdate = useCallback(
    (updatedSlot: TeamSlotData) => {
      if (detailSlotIndex === null) return;
      setSlot(detailSlotIndex, updatedSlot);
    },
    [detailSlotIndex, setSlot]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (!party) {
    return (
      <div className="text-center py-24">
        <p className="text-slate-400">パーティが見つかりません</p>
      </div>
    );
  }

  return (
    <div className="flex gap-6">
      {/* Main content */}
      <div className="flex-1 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <button
              onClick={() => navigate("/parties")}
              className="text-sm text-slate-400 hover:text-slate-200 transition-colors mb-1"
            >
              &larr; パーティ一覧
            </button>
            <h2 className="text-xl font-bold text-slate-100">{party.name}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                showHistory
                  ? "bg-purple-600 text-white"
                  : "bg-slate-700 text-slate-300 hover:bg-slate-600"
              }`}
            >
              履歴
            </button>
          </div>
        </div>

        {/* Team grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {team.map((slot, i) => (
            <TeamSlot
              key={i}
              slot={slot}
              index={i}
              onClick={() => handleSlotClick(i)}
              onRemove={() => removeSlot(i)}
            />
          ))}
        </div>

        {/* Save controls */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg">
          <div className="flex gap-2">
            <input
              type="text"
              value={saveMessage}
              onChange={(e) => setSaveMessage(e.target.value)}
              placeholder="変更メッセージ（任意）"
              className="flex-1 px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2 bg-green-600 hover:bg-green-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {saving ? "保存中..." : "保存"}
            </button>
          </div>
        </div>
      </div>

      {/* History sidebar */}
      {showHistory && (
        <div className="w-72 bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg h-fit max-h-[80vh] overflow-y-auto custom-scrollbar">
          <h3 className="text-sm font-bold text-slate-300 mb-3">バージョン履歴</h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">履歴がありません</p>
          ) : (
            <div className="space-y-2">
              {history.map((version) => (
                <div
                  key={version.id}
                  className="bg-slate-900 rounded-lg p-3 border border-slate-700 hover:border-slate-500 transition-colors"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold text-slate-200">
                      v{version.versionNumber}
                    </span>
                    <span className="text-xs text-slate-500">
                      {new Date(version.createdAt).toLocaleDateString("ja-JP")}
                    </span>
                  </div>
                  {version.message && (
                    <p className="text-xs text-slate-400 mb-2">{version.message}</p>
                  )}
                  <div className="flex gap-1">
                    <button
                      onClick={() => handlePreviewVersion(version)}
                      className="text-xs px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded transition-colors"
                    >
                      プレビュー
                    </button>
                    <button
                      onClick={() => handleRevert(version.versionNumber)}
                      className="text-xs px-2 py-1 bg-amber-700 hover:bg-amber-600 text-white rounded transition-colors"
                    >
                      復元
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
