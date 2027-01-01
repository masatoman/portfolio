import type { CSSProperties } from "react";
import type { FortuneId } from "@/lib/types";

const COLORS = ["#ADC8B2", "#EBC06D", "#C2927D", "#DFD6CA", "#BF7955"];

/** 運勢ごとの一瞬の演出。 transform/opacity だけで動かす */
export function FortuneEffect({ fortuneId }: { fortuneId: FortuneId }) {
  if (fortuneId === "daikichi") {
    return (
      <div className="fx-layer" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => {
          const angle = (i / 18) * Math.PI * 2;
          const dist = 90 + (i % 3) * 40;
          const style = {
            background: COLORS[i % COLORS.length],
            "--dx": `${Math.round(Math.cos(angle) * dist)}px`,
            "--dy": `${Math.round(Math.sin(angle) * dist * 0.7 + 40)}px`,
            "--r": `${(i % 2 ? 1 : -1) * (120 + i * 20)}deg`,
          } as CSSProperties;
          return <span key={i} className="confetti" style={style} />;
        })}
      </div>
    );
  }
  if (fortuneId === "kyo" || fortuneId === "daikyo") return null; // カード自体を傾ける/裏返す (CSS)
  return (
    <div className="fx-layer" aria-hidden="true">
      <span className="glow" />
      {Array.from({ length: 6 }, (_, i) => {
        const style = {
          background: COLORS[(i + 1) % COLORS.length],
          "--dx": `${(i - 2.5) * 36}px`,
          "--dy": `${60 + (i % 2) * 30}px`,
          "--r": `${i * 60}deg`,
        } as CSSProperties;
        return <span key={i} className="confetti" style={style} />;
      })}
    </div>
  );
}
