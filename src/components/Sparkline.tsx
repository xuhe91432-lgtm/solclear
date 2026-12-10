"use client";

import type { OhlcvPoint } from "@/lib/types";
import { formatPrice } from "@/lib/verdict";

interface SparklineProps {
  points: OhlcvPoint[];
}

export function Sparkline({ points }: SparklineProps) {
  if (!points || points.length < 2) {
    return (
      <div className="flex h-28 items-center justify-center border border-[#dcdcd4] bg-[#fafaf7] text-xs font-mono-num text-[#7c828a]">
        24H OHLCV NOT AVAILABLE FOR THIS POOL
      </div>
    );
  }

  const width = 420;
  const height = 104;
  const padX = 8;
  const padY = 12;

  const prices = points.map((p) => p.close);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = maxP - minP || maxP * 0.01 || 1;

  const coords = points.map((pt, idx) => {
    const x = padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (pt.close - minP) / span) * (height - padY * 2);
    return { x, y };
  });

  const pathD = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const first = prices[0];
  const last = prices[prices.length - 1];
  const isUp = last >= first;
  const strokeColor = isUp ? "#0b7a53" : "#c62828";
  const lastCoord = coords[coords.length - 1];

  return (
    <div className="border border-[#dcdcd4] bg-[#fafaf7] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px] font-mono-num uppercase tracking-wider text-[#565c63]">
        <span>24H PRICE PULSE ({points.length}H)</span>
        <span>
          L {formatPrice(minP)} · H {formatPrice(maxP)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-24 w-full overflow-visible"
        role="img"
        aria-label="24-hour price chart"
      >
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="#dcdcd4"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinejoin="miter" />
        <circle cx={lastCoord.x} cy={lastCoord.y} r="3.5" fill={strokeColor} />
      </svg>
    </div>
  );
}
