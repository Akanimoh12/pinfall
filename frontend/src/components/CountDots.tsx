export function CountDots({ lit, total = 3 }: { lit: number; total?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
        <div
          key={n}
          className={`flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] font-display text-[22px] transition-all duration-300 ${
            n <= lit ? "border-copper bg-copper text-ink" : "border-edge text-[#6B5241]"
          }`}
        >
          {n}
        </div>
      ))}
    </div>
  );
}
