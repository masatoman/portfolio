import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import fortunes from "@/data/fortunes.json";
import poems from "@/data/poems.json";
import traditional from "@/data/traditional-items.json";
import original from "@/data/original-items.json";
import animals from "@/data/guardian-animals.json";
import extras from "@/data/extras.json";

const ids = fortunes.map((f) => f.id);
const root = join(__dirname, "../..");

describe("同梱データのスキーマ", () => {
  it("運勢は 7 種、 重み合計 100、 色と読みがある", () => {
    expect(ids).toEqual(["daikichi", "chukichi", "shokichi", "kichi", "suekichi", "kyo", "daikyo"]);
    expect(fortunes.reduce((s, f) => s + f.weight, 0)).toBe(100);
    for (const f of fortunes) {
      expect(f.color).toMatch(/^#[0-9A-F]{6}$/i);
      expect(f.name && f.reading).toBeTruthy();
    }
  });

  it("五句は運勢ごとに 10 首、 各 5 句と解説", () => {
    expect(poems).toHaveLength(70);
    expect(new Set(poems.map((p) => p.id)).size).toBe(70);
    for (const id of ids) expect(poems.filter((p) => p.fortuneId === id)).toHaveLength(10);
    for (const p of poems) {
      expect(p.lines).toHaveLength(5);
      p.lines.forEach((l) => expect(l.trim().length).toBeGreaterThan(0));
      expect(p.message.length).toBeGreaterThan(0);
    }
  });

  it("伝統 15 項目 × 7 運勢 × 3 候補 = 315", () => {
    expect(traditional).toHaveLength(15);
    let n = 0;
    for (const item of traditional) {
      expect(Object.keys(item.byFortune).sort()).toEqual([...ids].sort());
      for (const id of ids) {
        const list = item.byFortune[id as keyof typeof item.byFortune];
        expect(list).toHaveLength(3);
        n += list.length;
      }
    }
    expect(n).toBe(315);
  });

  it("オリジナル 8 項目 283 候補 (重複なし)", () => {
    expect(original).toHaveLength(8);
    expect(original.reduce((s, o) => s + o.options.length, 0)).toBe(283);
    for (const o of original) expect(new Set(o.options).size).toBe(o.options.length);
  });

  it("守護動物 20 種すべてに画像がある", () => {
    expect(animals).toHaveLength(20);
    for (const a of animals) {
      const file = a.image.replace("assets/guardian-animals/", "assets/animals/");
      expect(existsSync(join(root, file)), file).toBe(true);
      expect(a.name && a.meaning && a.message).toBeTruthy();
    }
  });

  it("開運ミッション・称号は各 20", () => {
    expect(extras.missions).toHaveLength(20);
    expect(extras.titles).toHaveLength(20);
  });
});
