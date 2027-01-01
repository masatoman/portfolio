import type { OmikujiResult } from "./types";
import { S } from "./strings";
import { drawSprig, SPRIG_W } from "./sprig";

/**
 * 結果モデルから縦長 PNG を描く。 画面の DOM・スクロール位置・ビューポートには依存しない。
 * 論理幅 390 で組版し、 既定 2 倍 (780px) で出力。 端末の Canvas 上限を超えそうなら倍率を下げる。
 */

const W = 390;
const PAD = 16; // 運勢色の外枠
const INNER = 20; // 内枠の内側余白
const INK = "#352C29";
const SUB = "#78674F";
const PAPER = "#FFFCF6";
const LINE = "#E4DCCF";
const SOFT = "#EBE6DC";
const HEAD = '"Mochiy Pop One", "Omikuji Fallback", sans-serif';
const BODY = '"Yomogi", "Omikuji Fallback", sans-serif';
/** iOS Safari の Canvas 面積上限 (約 16.7M px) より少し下 */
const MAX_AREA = 16_000_000;
const MAX_SIDE = 16_000;

type Ctx = CanvasRenderingContext2D;

const NO_LINE_START = "、。，．・：；？！ー…‥」』）】〉》ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ";

/** 日本語向けの文字単位折り返し (行頭禁則だけ簡易対応) */
export function wrapText(ctx: Pick<Ctx, "measureText">, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of Array.from(text)) {
    const next = line + ch;
    if (line && ctx.measureText(next).width > maxWidth) {
      // 行頭禁則の文字は、 はみ出させず直前の 1 文字と一緒に次の行へ送る
      const chars = Array.from(line);
      if (NO_LINE_START.includes(ch) && chars.length > 1) {
        lines.push(chars.slice(0, -1).join(""));
        line = chars[chars.length - 1] + ch;
      } else {
        lines.push(line);
        line = ch;
      }
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function pickScale(height: number, preferred = 2): number {
  let scale = preferred;
  while (scale > 0.5 && (W * scale * height * scale > MAX_AREA || height * scale > MAX_SIDE)) scale -= 0.25;
  return scale;
}

type Op = (ctx: Ctx, y: number) => void;

class Layout {
  ops: { y: number; op: Op }[] = [];
  y = 0;
  add(height: number, op: Op) {
    const y = this.y;
    this.ops.push({ y, op });
    this.y += height;
  }
  gap(h: number) {
    this.y += h;
  }
}

function pillPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function loadImage(src: string, timeoutMs: number): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function build(ctx: Ctx, r: OmikujiResult, animal: HTMLImageElement | null, siteUrl: string): Layout {
  const L = new Layout();
  const left = PAD + INNER;
  const right = W - PAD - INNER;
  const width = right - left;
  const center = W / 2;

  L.gap(PAD + 32);
  L.add(34, (c, y) => {
    c.font = `22px ${HEAD}`;
    c.fillStyle = INK;
    c.textAlign = "center";
    c.fillText(S.resultHeading, center, y + 26);
    const hw = c.measureText(S.resultHeading).width / 2;
    drawSprig(c, center - hw - 12 - SPRIG_W * 0.75, y + 5, 0.75, true);
    drawSprig(c, center + hw + 12, y + 5, 0.75);
  });
  L.add(96, (c, y) => {
    c.font = `76px ${HEAD}`;
    c.fillStyle = INK;
    c.textAlign = "center";
    c.fillText(r.fortune.name, center, y + 80);
  });
  L.add(20, (c, y) => {
    c.font = `14px ${BODY}`;
    c.fillStyle = SUB;
    c.textAlign = "center";
    c.fillText(`${r.fortune.reading}　${r.year}`, center, y + 14);
  });
  L.add(30, (c, y) => {
    c.fillStyle = r.fortune.color;
    pillPath(c, center - width * 0.3, y + 12, width * 0.6, 4, 2);
    c.fill();
  });

  // 縦書き五句 (右から左)
  const poemSize = 21;
  const step = poemSize * 1.12;
  const maxChars = Math.max(...r.poem.lines.map((l) => Array.from(l).length));
  const colW = 44;
  const poemH = maxChars * step + 16;
  L.add(poemH + 8, (c, y) => {
    const totalW = colW * r.poem.lines.length;
    const startX = center + totalW / 2 - colW / 2;
    r.poem.lines.forEach((line, i) => {
      const x = startX - i * colW;
      if (i > 0) {
        c.fillStyle = r.fortune.color;
        c.fillRect(x + colW / 2 - 1, y, 2, poemH - 8);
      }
      drawVertical(c, line, x, y + 4, poemSize, step);
    });
  });

  // 御神訓
  const section = (title: string) => {
    L.gap(14);
    L.add(36, (c, y) => {
      c.fillStyle = LINE;
      c.fillRect(left, y, width, 2);
      c.font = `16px ${HEAD}`;
      c.fillStyle = SUB;
      c.textAlign = "center";
      c.fillText(title, center, y + 28);
    });
  };
  section(S.poemHeading);
  ctx.font = `18px ${BODY}`;
  const oracle = wrapText(ctx, r.poem.message, width);
  L.add(oracle.length * 30 + 4, (c, y) => {
    c.font = `18px ${BODY}`;
    c.fillStyle = INK;
    c.textAlign = "center";
    oracle.forEach((l, i) => c.fillText(l, center, y + 22 + i * 30));
  });

  // 伝統 15 項目
  section(S.traditionalHeading);
  const pillW = 66;
  const textX = left + pillW + 10;
  const textW = right - textX;
  r.traditional.forEach((item, idx) => {
    ctx.font = `15px ${BODY}`;
    const lines = wrapText(ctx, item.text, textW);
    const h = Math.max(30, lines.length * 25) + 14;
    L.add(h, (c, y) => {
      c.fillStyle = INK;
      pillPath(c, left, y + 6, pillW, 28, 14);
      c.fill();
      c.font = `14px ${HEAD}`;
      c.fillStyle = PAPER;
      c.textAlign = "center";
      c.fillText(item.label, left + pillW / 2, y + 25);
      c.font = `15px ${BODY}`;
      c.fillStyle = INK;
      c.textAlign = "left";
      lines.forEach((l, i) => c.fillText(l, textX, y + 25 + i * 25));
      if (idx < r.traditional.length - 1) {
        c.fillStyle = LINE;
        c.fillRect(left, y + h - 1, width, 1);
      }
    });
  });

  // 面白い 8 項目 + 開運ミッション + 称号
  section(S.funHeading);
  const funRows = [
    ...r.original.map((o) => ({ label: o.label, value: o.value })),
    { label: S.missionLabel, value: r.mission },
    { label: S.titleLabel, value: r.title },
  ];
  const funPillW = 150;
  const funX = left + funPillW + 10;
  funRows.forEach((row, idx) => {
    ctx.font = `16px ${BODY}`;
    const lines = wrapText(ctx, row.value, right - funX);
    const h = Math.max(30, lines.length * 25) + 12;
    L.add(h, (c, y) => {
      c.fillStyle = SOFT;
      pillPath(c, left, y + 5, funPillW, 28, 14);
      c.fill();
      c.font = `13px ${HEAD}`;
      c.fillStyle = INK;
      c.textAlign = "center";
      c.fillText(row.label, left + funPillW / 2, y + 24);
      c.font = `16px ${BODY}`;
      c.textAlign = "left";
      lines.forEach((l, i) => c.fillText(l, funX, y + 25 + i * 25));
      if (idx < funRows.length - 1) {
        c.fillStyle = LINE;
        c.fillRect(left, y + h - 1, width, 1);
      }
    });
  });

  // 守護動物 (カード内の最下部)
  L.gap(20);
  ctx.font = `17px ${BODY}`;
  const animalMsg = wrapText(ctx, r.animal.message, width - 40);
  const gH = 24 + 24 + 44 + 200 + 28 + animalMsg.length * 28 + 24;
  L.add(gH, (c, y) => {
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(left, y, width, gH, 12);
    c.stroke();
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(left + 4, y + 4, width - 8, gH - 8, 9);
    c.stroke();
    c.textAlign = "center";
    c.fillStyle = INK;
    c.font = `15px ${BODY}`;
    c.fillText(S.guardianHeading, center, y + 40);
    c.font = `30px ${HEAD}`;
    c.fillText(r.animal.name, center, y + 82);
    const aw = c.measureText(r.animal.name).width / 2;
    drawSprig(c, center - aw - 12 - SPRIG_W * 0.7, y + 58, 0.7, true);
    drawSprig(c, center + aw + 12, y + 58, 0.7);
    const imgY = y + 92;
    c.fillStyle = SOFT;
    c.beginPath();
    c.ellipse(center, imgY + 150, 90, 40, 0, 0, Math.PI * 2);
    c.fill();
    if (animal) c.drawImage(animal, center - 100, imgY, 200, 200);
    c.font = `15px ${HEAD}`;
    c.fillStyle = SUB;
    c.fillText(S.guardianMeaning(r.animal.meaning), center, imgY + 222);
    c.font = `17px ${BODY}`;
    c.fillStyle = INK;
    animalMsg.forEach((l, i) => c.fillText(l, center, imgY + 252 + i * 28));
  });

  L.gap(20);
  ctx.font = `11px ${BODY}`;
  const disclaimer = wrapText(ctx, S.disclaimer, width);
  L.add(disclaimer.length * 18 + (siteUrl ? 20 : 0), (c, y) => {
    c.font = `11px ${BODY}`;
    c.fillStyle = SUB;
    c.textAlign = "center";
    disclaimer.forEach((l, i) => c.fillText(l, center, y + 13 + i * 18));
    if (siteUrl) c.fillText(siteUrl, center, y + 13 + disclaimer.length * 18);
  });
  L.gap(INNER + PAD + 8);
  return L;
}

const ROTATE = "ー〜…‥―－";
const SHIFT = "、。，．";

function drawVertical(c: Ctx, text: string, cx: number, top: number, size: number, step: number) {
  c.font = `${size}px ${BODY}`;
  c.fillStyle = INK;
  c.textAlign = "center";
  c.textBaseline = "middle";
  Array.from(text).forEach((ch, i) => {
    const cy = top + step * i + step / 2;
    if (ROTATE.includes(ch)) {
      c.save();
      c.translate(cx, cy);
      c.rotate(Math.PI / 2);
      c.fillText(ch, 0, 0);
      c.restore();
    } else if (SHIFT.includes(ch)) {
      c.fillText(ch, cx + size * 0.6, cy - size * 0.55);
    } else {
      c.fillText(ch, cx, cy);
    }
  });
  c.textBaseline = "alphabetic";
}

export type RenderOptions = {
  animalSrc: string;
  siteUrl?: string;
  scale?: number;
  /** 画像読み込み待ちの上限 */
  imageTimeoutMs?: number;
};

export async function renderResultPng(r: OmikujiResult, opts: RenderOptions): Promise<Blob> {
  const animal = await loadImage(opts.animalSrc, opts.imageTimeoutMs ?? 4000);
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("canvas unsupported");
  const layout = build(measure, r, animal, opts.siteUrl ?? "");
  const height = Math.ceil(layout.y);
  const scale = pickScale(height, opts.scale ?? 2);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unsupported");
  ctx.scale(scale, scale);

  // 紙面: 背景 → 運勢色の外枠 → 紙 → 二重線
  ctx.fillStyle = "#F3ECE2";
  ctx.fillRect(0, 0, W, height);
  ctx.fillStyle = r.fortune.color;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, height, 20);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.roundRect(PAD, PAD, W - PAD * 2, height - PAD * 2, 8);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(PAD + 4, PAD + 4, W - PAD * 2 - 8, height - PAD * 2 - 8, 6);
  ctx.stroke();

  // 本文 (Yomogi) は画面と同じく細い縁取りで少し太く見せる
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    fill(text, x, y, maxWidth);
    if (ctx.font.includes("Yomogi")) {
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.45;
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y, maxWidth);
      ctx.restore();
    }
  };

  for (const { y, op } of layout.ops) {
    ctx.save();
    op(ctx, y);
    ctx.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  // 低メモリ端末向けにすぐ解放
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("toBlob failed");
  return blob;
}
