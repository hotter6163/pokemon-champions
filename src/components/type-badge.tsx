"use client";

import { TYPE_COLORS, TYPE_NAMES_JA } from "@/lib/constants";

interface TypeBadgeProps {
  type: string;
  onClick?: () => void;
  active?: boolean;
  size?: "sm" | "md";
}

export function TypeBadge({ type, onClick, active, size = "sm" }: TypeBadgeProps) {
  const bgColor = TYPE_COLORS[type] ?? "#888";
  const label = TYPE_NAMES_JA[type] ?? type;

  const sizeClasses = size === "sm" ? "text-xs px-2 py-0.5" : "text-sm px-3 py-1";

  return (
    <span
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") onClick();
            }
          : undefined
      }
      className={`inline-block rounded-full font-bold text-white select-none ${sizeClasses} ${
        onClick ? "cursor-pointer hover:opacity-80 transition-opacity" : ""
      } ${active === false ? "opacity-40" : ""}`}
      style={{ backgroundColor: bgColor }}
    >
      {label}
    </span>
  );
}
