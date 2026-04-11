import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import { fetchParties, createParty, deleteParty } from "@/lib/api";
import type { Party } from "@/lib/api";

export function PartiesPage() {
  const [parties, setParties] = useState<Party[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  const loadParties = useCallback(() => {
    setLoading(true);
    fetchParties()
      .then((data) => {
        setParties(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  const handleCreate = useCallback(async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const party = await createParty(newName.trim(), []);
      setShowCreate(false);
      setNewName("");
      navigate(`/parties/${party.id}`);
    } catch {
      // Error handling can be added later
    } finally {
      setCreating(false);
    }
  }, [newName, navigate]);

  const handleDelete = useCallback(
    async (e: React.MouseEvent, id: number) => {
      e.stopPropagation();
      if (!window.confirm("このパーティを削除しますか?")) return;
      try {
        await deleteParty(id);
        setParties((prev) => prev.filter((p) => p.id !== id));
      } catch {
        // Error handling can be added later
      }
    },
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-100">パーティ管理</h2>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
        >
          新規パーティ作成
        </button>
      </div>

      {/* Create dialog */}
      {showCreate && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg">
          <h3 className="text-sm font-bold text-slate-300 mb-3">パーティ名を入力</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
              placeholder="パーティ名..."
              className="flex-1 px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <button
              onClick={handleCreate}
              disabled={creating || !newName.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {creating ? "作成中..." : "作成"}
            </button>
            <button
              onClick={() => {
                setShowCreate(false);
                setNewName("");
              }}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm rounded-lg transition-colors"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* Party list */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
        </div>
      ) : parties.length === 0 ? (
        <div className="text-center py-24">
          <p className="text-slate-400">パーティがまだありません</p>
          <p className="text-sm text-slate-500 mt-1">
            「新規パーティ作成」からパーティを作成してください
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {parties.map((party) => (
            <div
              key={party.id}
              onClick={() => navigate(`/parties/${party.id}`)}
              className="bg-slate-800 rounded-xl border border-slate-700 p-4 shadow-lg hover:border-blue-500 transition-colors cursor-pointer group relative"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") navigate(`/parties/${party.id}`);
              }}
            >
              {/* Delete button */}
              <button
                onClick={(e) => handleDelete(e, party.id)}
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-700 hover:bg-red-600 text-slate-400 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all z-10"
                aria-label="パーティを削除"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>

              <h3 className="text-base font-bold text-slate-100 mb-2">{party.name}</h3>

              {/* Pokemon sprites preview */}
              <div className="flex gap-1 mb-3">
                {party.snapshot.slice(0, 6).map((slot, i) =>
                  slot.pokemon ? (
                    <img
                      key={i}
                      src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${slot.pokemon.nationalDexNumber}.png`}
                      alt={slot.pokemon.nameJa ?? slot.pokemon.name}
                      width={40}
                      height={40}
                      className="pixelated"
                    />
                  ) : (
                    <div
                      key={i}
                      className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center"
                    >
                      <span className="text-xs text-slate-500">?</span>
                    </div>
                  )
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>v{party.latestVersion}</span>
                <span>{new Date(party.updatedAt).toLocaleDateString("ja-JP")}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
