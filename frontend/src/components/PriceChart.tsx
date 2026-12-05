"use client";

/** Small SVG line chart with a dashed "line" and an optional marker. */
export function PriceChart({
  values,
  line,
  min,
  max,
  marker,
  markerColor = "#E39A5B",
  slots = 12,
  label,
}: {
  values: number[];
  line: number;
  min: number;
  max: number;
  marker?: number;
  markerColor?: string;
  slots?: number;
  label: string;
}) {
  const W = 600, H = 260;
  const n = Math.max(slots, values.length);
  const X = (i: number) => 20 + i * (560 / Math.max(1, n - 1));
  const Y = (v: number) => H - 20 - ((v - min) / (max - min)) * (H - 40);
  const pts = values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const ly = Y(line);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full rounded-2xl bg-[#170F0B]">
      <rect x="0" y={ly} width={W} height={Math.max(0, H - ly)} fill="#22150E" />
      <line x1="0" y1={ly} x2={W} y2={ly} stroke="#E39A5B" strokeWidth="2" strokeDasharray="8 6" />
      <text x="12" y={ly - 10} fill="#E39A5B" fontFamily="JetBrains Mono, monospace" fontSize="13">
        YOUR LINE ${line.toLocaleString("en-US")}
      </text>
      {values.length > 1 && (
        <polyline points={pts} fill="none" stroke="#F3E6D8" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {marker !== undefined && marker >= 0 && marker < values.length && (
        <g>
          <circle cx={X(marker)} cy={Y(values[marker])} r="9" fill={markerColor} />
          <circle cx={X(marker)} cy={Y(values[marker])} r="18" fill="none" stroke={markerColor} strokeWidth="2" opacity=".5" />
        </g>
      )}
    </svg>
  );
}
