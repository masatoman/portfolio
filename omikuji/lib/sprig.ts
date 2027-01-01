/**
 * モックアップの「実つきの小枝」 飾り。 画像を増やさないよう、 パスを計算で作る。
 * 同じパスを画面 (SVG) と保存画像 (Canvas の Path2D) の両方で使う。
 */
export const SPRIG_W = 64;
export const SPRIG_H = 32;

export type SprigPart = { d: string; fill?: string; stroke?: string; width?: number };

const STEM = "#8FA98B";
const LEAF_A = "#A9C3A4";
const LEAF_B = "#8FB08A";
const BERRY = "#E3BE5A";

const r = (n: number) => Math.round(n * 100) / 100;

/** 3 次ベジェ上の点と接線 */
function bezier(t: number, p: number[][]) {
  const u = 1 - t;
  const pt = [0, 1].map((k) => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k]);
  const d = [0, 1].map(
    (k) => 3 * u * u * (p[1][k] - p[0][k]) + 6 * u * t * (p[2][k] - p[1][k]) + 3 * t * t * (p[3][k] - p[2][k]),
  );
  return { pt, angle: Math.atan2(d[1], d[0]) };
}

function leaf(x: number, y: number, angle: number, len: number, wid: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tx = x + dx * len;
  const ty = y + dy * len;
  const mx = x + (dx * len) / 2;
  const my = y + (dy * len) / 2;
  const nx = -dy * wid;
  const ny = dx * wid;
  return `M${r(x)} ${r(y)}Q${r(mx + nx)} ${r(my + ny)} ${r(tx)} ${r(ty)}Q${r(mx - nx)} ${r(my - ny)} ${r(x)} ${r(y)}Z`;
}

function circle(cx: number, cy: number, rad: number) {
  return `M${r(cx - rad)} ${r(cy)}a${rad} ${rad} 0 1 0 ${rad * 2} 0a${rad} ${rad} 0 1 0 ${-rad * 2} 0Z`;
}

function build(): SprigPart[] {
  const P = [
    [3, 27],
    [18, 24],
    [36, 16],
    [58, 6],
  ];
  const parts: SprigPart[] = [
    { d: `M${P[0].join(" ")}C${P[1].join(" ")} ${P[2].join(" ")} ${P[3].join(" ")}`, stroke: STEM, width: 1.6 },
  ];
  const leaves: string[] = [];
  const leaves2: string[] = [];
  [0.18, 0.34, 0.5, 0.66, 0.8].forEach((t, i) => {
    const { pt, angle } = bezier(t, P);
    const side = i % 2 ? 1 : -1;
    const d = leaf(pt[0], pt[1], angle + side * 0.95, 11 - i, 3.6);
    (i % 2 ? leaves : leaves2).push(d);
  });
  parts.push({ d: leaves.join(""), fill: LEAF_A }, { d: leaves2.join(""), fill: LEAF_B });
  const tip = bezier(1, P).pt;
  parts.push({
    d: [circle(tip[0], tip[1], 2.6), circle(tip[0] - 4, tip[1] - 4, 2.2), circle(tip[0] - 1, tip[1] + 4.5, 2)].join(""),
    fill: BERRY,
  });
  return parts;
}

export const SPRIG_PARTS: SprigPart[] = build();

/** Canvas に描く。 flip=true で左右反転 */
export function drawSprig(c: CanvasRenderingContext2D, x: number, y: number, scale: number, flip = false) {
  c.save();
  c.translate(x, y);
  c.scale(flip ? -scale : scale, scale);
  if (flip) c.translate(-SPRIG_W, 0);
  for (const p of SPRIG_PARTS) {
    const path = new Path2D(p.d);
    if (p.fill) {
      c.fillStyle = p.fill;
      c.fill(path);
    }
    if (p.stroke) {
      c.strokeStyle = p.stroke;
      c.lineWidth = p.width ?? 1;
      c.lineCap = "round";
      c.stroke(path);
    }
  }
  c.restore();
}
