import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import type { Item } from "@pokemon-champions/shared";

interface ItemSelectorProps {
  items: Item[];
  selectedItem: Item | null;
  pokemonName?: string; // For mega stone filtering
  onSelect: (item: Item | null) => void;
}

// Category tab definitions
type CategoryTab = "all" | "held_item" | "berry" | "mega_stone";

const CATEGORY_TABS: { key: CategoryTab; label: string }[] = [
  { key: "all", label: "\u3059\u3079\u3066" },
  { key: "held_item", label: "\u3069\u3046\u3050" },
  { key: "berry", label: "\u304D\u306E\u307F" },
  { key: "mega_stone", label: "\u30E1\u30AC\u30B9\u30C8\u30FC\u30F3" },
];

// Category display labels for the button
const CATEGORY_LABELS: Record<string, string> = {
  held_item: "\u3069\u3046\u3050",
  berry: "\u304D\u306E\u307F",
  mega_stone: "\u30E1\u30AC\u30B9\u30C8\u30FC\u30F3",
};

// Truncate text to a max length
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}

export function ItemSelector({
  items,
  selectedItem,
  pokemonName,
  onSelect,
}: ItemSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<CategoryTab>("all");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filter items by category tab and search query
  const filteredItems = useMemo(() => {
    let filtered = items;

    // Filter by category
    if (activeTab !== "all") {
      filtered = filtered.filter((item) => item.category === activeTab);
    }

    // For mega stones in non-"all" tabs, filter by pokemon name if provided
    if (activeTab === "mega_stone" && pokemonName) {
      const relevant = filtered.filter(
        (item) =>
          item.targetPokemonName?.toLowerCase() === pokemonName.toLowerCase()
      );
      // Show relevant ones first, then the rest
      const others = filtered.filter(
        (item) =>
          item.targetPokemonName?.toLowerCase() !== pokemonName.toLowerCase()
      );
      filtered = [...relevant, ...others];
    }

    // Filter by search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          (item.nameJa?.toLowerCase().includes(q) ?? false) ||
          item.name.toLowerCase().includes(q) ||
          (item.effect?.toLowerCase().includes(q) ?? false)
      );
    }

    return filtered;
  }, [items, activeTab, searchQuery, pokemonName]);

  // Close on click-outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target instanceof Node ? e.target : null)
      ) {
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
    (item: Item) => {
      onSelect(item);
      setIsOpen(false);
      setSearchQuery("");
    },
    [onSelect]
  );

  const handleClear = useCallback(() => {
    onSelect(null);
    setIsOpen(false);
    setSearchQuery("");
  }, [onSelect]);

  const handleTabChange = useCallback((tab: CategoryTab) => {
    setActiveTab(tab);
    setSearchQuery("");
  }, []);

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger button */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-left flex items-center gap-2 hover:border-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
      >
        {selectedItem ? (
          <>
            <span className="text-slate-200 truncate flex-1">
              {selectedItem.nameJa ?? selectedItem.name}
            </span>
            <span className="text-xs text-slate-500 shrink-0">
              {CATEGORY_LABELS[selectedItem.category] ?? selectedItem.category}
            </span>
          </>
        ) : (
          <span className="text-slate-500 flex-1">
            {"\u6301\u3061\u7269\u3092\u9078\u629E..."}
          </span>
        )}
        <svg
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-600 rounded-lg shadow-2xl overflow-hidden">
          {/* Category tabs */}
          <div className="flex border-b border-slate-700">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
                  activeTab === tab.key
                    ? "text-blue-300 border-b-2 border-blue-400 bg-slate-700/50"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-700/30"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search input */}
          <div className="p-2 border-b border-slate-700">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={"\u30A2\u30A4\u30C6\u30E0\u540D\u3067\u691C\u7D22..."}
              className="w-full px-3 py-1.5 bg-slate-900 border border-slate-600 rounded text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Clear button */}
          {selectedItem && (
            <div className="px-2 pt-2">
              <button
                type="button"
                onClick={handleClear}
                className="w-full px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors text-left"
              >
                {"\u30AF\u30EA\u30A2"}
              </button>
            </div>
          )}

          {/* Item list */}
          <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
            {filteredItems.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-4">
                {"\u8A72\u5F53\u3059\u308B\u30A2\u30A4\u30C6\u30E0\u304C\u3042\u308A\u307E\u305B\u3093"}
              </p>
            ) : (
              filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                // Highlight mega stones that match the current pokemon
                const isRelevantMega =
                  item.category === "mega_stone" &&
                  pokemonName &&
                  item.targetPokemonName?.toLowerCase() ===
                    pokemonName.toLowerCase();
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={`w-full text-left px-3 py-2 rounded transition-colors ${
                      isSelected
                        ? "bg-blue-600/30 text-blue-200"
                        : "text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm truncate flex-1">
                        {item.nameJa ?? item.name}
                        {isRelevantMega && (
                          <span className="ml-1 text-xs text-purple-400">
                            {"\u2605"}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-slate-500 shrink-0">
                        {CATEGORY_LABELS[item.category] ?? item.category}
                      </span>
                    </div>
                    {item.effect && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {truncateText(item.effect, 50)}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
