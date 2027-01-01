import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/lib/fonts.generated.json";
import { pickScale, wrapText } from "@/lib/renderImage";

const root = join(__dirname, "../..");
const read = (f: string) => readFileSync(join(root, f), "utf8");

function textOf(value: unknown, skip = new Set(["id", "fortuneId", "image", "color"])): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((v) => textOf(v, skip)).join("");
  if (value && typeof value === "object")
    return Object.entries(value)
      .filter(([k]) => !skip.has(k))
      .map(([, v]) => textOf(v, skip))
      .join("");
  return "";
}

describe("フォントのサブセット", () => {
  const dataText = ["fortunes", "poems", "traditional-items", "original-items", "guardian-animals", "extras"]
    .map((f) => textOf(JSON.parse(read(`data/${f}.json`))))
    .join("");
  const stringsText = read("lib/strings.ts");

  it("本文フォントは全データと UI 文言の文字を収録している", () => {
    const missing = [...new Set(dataText + stringsText)].filter(
      (c) => !/\s/.test(c) && !manifest.yomogi.chars.includes(c) && !manifest.yomogi.missing.includes(c),
    );
    expect(missing.join("")).toBe("");
  });

  it("元フォントに無い文字がデータ・UI 文言に使われていない", () => {
    const used = new Set(dataText + stringsText.replace(/\/\/.*$/gm, ""));
    const lacking = [...manifest.yomogi.missing].filter((c) => used.has(c));
    expect(lacking.join("")).toBe("");
  });

  it("見出しフォントは運勢名・ラベル・動物名・数字を収録している", () => {
    const heads = JSON.parse(read("data/fortunes.json")).map((f: { name: string }) => f.name).join("") +
      JSON.parse(read("data/traditional-items.json")).map((t: { label: string }) => t.label).join("") +
      JSON.parse(read("data/original-items.json")).map((t: { label: string }) => t.label).join("") +
      JSON.parse(read("data/guardian-animals.json")).map((a: { name: string }) => a.name).join("") +
      "0123456789おみくじ";
    const missing = [...new Set(heads)].filter((c) => !manifest.mochiy.chars.includes(c));
    expect(missing.join("")).toBe("");
  });

  it("フォント合計 300KB 以下", () => {
    expect(manifest.mochiy.bytes + manifest.yomogi.bytes).toBeLessThan(300 * 1024);
  });
});

describe("画像書き出しの組版", () => {
  const fake = { measureText: (s: string) => ({ width: Array.from(s).length * 10 }) as TextMetrics };

  it("幅で折り返し、 句読点・小さいかなは行頭に置かず幅も超えない", () => {
    expect(wrapText(fake, "あいうえおかきくけこ", 50)).toEqual(["あいうえお", "かきくけこ"]);
    expect(wrapText(fake, "あいうえお。かきく", 50)).toEqual(["あいうえ", "お。かきく"]);
    for (const l of wrapText(fake, "熱くなったら一度お茶にしよう。笑って仕切り直そう。", 50))
      expect(Array.from(l).length * 10).toBeLessThanOrEqual(50);
  });

  it("Canvas 上限を超える高さでは倍率を下げる", () => {
    expect(pickScale(4000)).toBe(2);
    expect(pickScale(9000)).toBeLessThan(2);
    const s = pickScale(30_000);
    expect(390 * s * 30_000 * s).toBeLessThanOrEqual(16_000_000);
  });
});
