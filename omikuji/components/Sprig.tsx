import { SPRIG_H, SPRIG_PARTS, SPRIG_W } from "@/lib/sprig";

/** 飾りの小枝 (読み上げ対象外) */
export function Sprig({ flip = false, className }: { flip?: boolean; className?: string }) {
  return (
    <svg
      className={`sprig${flip ? " sprig-flip" : ""}${className ? ` ${className}` : ""}`}
      viewBox={`0 0 ${SPRIG_W} ${SPRIG_H}`}
      width={SPRIG_W}
      height={SPRIG_H}
      aria-hidden="true"
      focusable="false"
    >
      {SPRIG_PARTS.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ?? "none"}
          stroke={p.stroke}
          strokeWidth={p.width}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/** 見出しを左右の小枝で挟む */
export function SprigPair({ children, size = 44 }: { children: React.ReactNode; size?: number }) {
  return (
    <span className="sprig-pair" style={{ "--sprig-w": `${size}px` } as React.CSSProperties}>
      <Sprig flip />
      {children}
      <Sprig />
    </span>
  );
}
