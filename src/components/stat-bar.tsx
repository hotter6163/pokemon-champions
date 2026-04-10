"use client";

interface StatBarProps {
  label: string;
  value: number;
  max?: number;
  color?: string;
  compact?: boolean;
}

export function StatBar({
  label,
  value,
  max = 255,
  color = "#6390F0",
  compact = false,
}: StatBarProps) {
  const widthPercent = Math.min((value / max) * 100, 100);

  if (compact) {
    return (
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-slate-400 w-6 text-right">{label}</span>
        <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${widthPercent}%`, backgroundColor: color }}
          />
        </div>
        <span className="text-[10px] text-slate-300 w-6 text-right">{value}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-400 w-8 text-right shrink-0">{label}</span>
      <span className="text-xs text-slate-200 w-8 text-right shrink-0 font-mono">
        {value}
      </span>
      <div className="flex-1 h-2.5 bg-slate-700 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${widthPercent}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
