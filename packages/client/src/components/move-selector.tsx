import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { TypeBadge } from "./type-badge";
import { TYPE_NAMES_JA } from "@pokemon-champions/shared";
import type { Move } from "@pokemon-champions/shared";

interface MoveSelectorProps {
  moves: Move[];
  selectedMove: Move | null;
  onSelect: (moveId: string) => void;
  label: string;
}

// Category display config
const CATEGORY_DISPLAY: Record<string, { icon: string; colorClass: string }> = {
  Physical: { icon: "\u2694", colorClass: "text-red-400" },
  Special: { icon: "\u2726", colorClass: "text-blue-400" },
  Status: { icon: "\u25C8", colorClass: "text-gray-400" },
};

function getCategoryDisplay(category: string): { icon: string; colorClass: string } {
  return CATEGORY_DISPLAY[category] ?? { icon: "?", colorClass: "text-slate-400" };
}

// Group moves by type
function groupMovesByType(moves: Move[]): Map<string, Move[]> {
  const groups = new Map<string, Move[]>();
  for (const move of moves) {
    const existing = groups.get(move.type);
    if (existing) {
      existing.push(move);
    } else {
      groups.set(move.type, [move]);
    }
  }
  return groups;
}

export function MoveSelector({ moves, selectedMove, onSelect, label }: MoveSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filter moves by search query
  const filteredMoves = useMemo(() => {
    if (!searchQuery) return moves;
    const q = searchQuery.toLowerCase();
    return moves.filter(
      (m) =>
        (m.nameJa?.toLowerCase().includes(q) ?? false) ||
        m.name.toLowerCase().includes(q)
    );
  }, [moves, searchQuery]);

  // Group filtered moves by type
  const groupedMoves = useMemo(() => groupMovesByType(filteredMoves), [filteredMoves]);

  // Close on click-outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const handleToggle = useCallback(() => {
    setIsOpen((prev) => !prev);
    setSearchQuery("");
  }, []);

  const handleSelect = useCallback(
    (moveId: string) => {
      onSelect(moveId);
      setIsOpen(false);
      setSearchQuery("");
    },
    [onSelect]
  );

  const handleClear = useCallback(() => {
    onSelect("");
    setIsOpen(false);
    setSearchQuery("");
  }, [onSelect]);

  return (
    <div ref={containerRef} className="relative">
      <label className="text-xs text-slate-500 mb-1 block">{label}</label>

      {/* Trigger button */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-left flex items-center gap-2 hover:border-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
      >
        {selectedMove ? (
          <>
            <TypeBadge type={selectedMove.type} size="sm" />
            <span className={getCategoryDisplay(selectedMove.category).colorClass}>
              {getCategoryDisplay(selectedMove.category).icon}
            </span>
            <span className="text-slate-200 truncate flex-1">
              {selectedMove.nameJa ?? selectedMove.name}
            </span>
            {selectedMove.power != null && (
              <span className="text-xs text-slate-400 shrink-0">
                威力:{selectedMove.power}
              </span>
            )}
          </>
        ) : (
          <span className="text-slate-500">技を選択...</span>
        )}
        <svg
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-600 rounded-lg shadow-2xl overflow-hidden">
          {/* Search input */}
          <div className="p-2 border-b border-slate-700">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="技名で検索..."
              className="w-full px-3 py-1.5 bg-slate-900 border border-slate-600 rounded text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Clear button */}
          {selectedMove && (
            <div className="px-2 pt-2">
              <button
                type="button"
                onClick={handleClear}
                className="w-full px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors text-left"
              >
                クリア
              </button>
            </div>
          )}

          {/* Move list */}
          <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
            {filteredMoves.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-4">
                該当する技がありません
              </p>
            ) : (
              Array.from(groupedMoves.entries()).map(([type, typeMoves]) => (
                <div key={type} className="mb-1">
                  {/* Type group header */}
                  <div className="px-2 py-1 flex items-center gap-1.5">
                    <TypeBadge type={type} size="sm" />
                    <span className="text-xs text-slate-500">
                      ({typeMoves.length})
                    </span>
                  </div>

                  {/* Moves in this type group */}
                  {typeMoves.map((move) => {
                    const catDisplay = getCategoryDisplay(move.category);
                    const isSelected = selectedMove?.id === move.id;
                    return (
                      <button
                        key={move.id}
                        type="button"
                        onClick={() => handleSelect(move.id.toString())}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm rounded transition-colors ${
                          isSelected
                            ? "bg-blue-600/30 text-blue-200"
                            : "text-slate-200 hover:bg-slate-700"
                        }`}
                      >
                        <span className={`w-4 text-center ${catDisplay.colorClass}`}>
                          {catDisplay.icon}
                        </span>
                        <span className="flex-1 text-left truncate">
                          {move.nameJa ?? move.name}
                        </span>
                        {move.power != null && (
                          <span className="text-xs text-slate-400 shrink-0">
                            威力:{move.power}
                          </span>
                        )}
                        {move.accuracy != null && (
                          <span className="text-xs text-slate-400 shrink-0">
                            命中:{move.accuracy}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
