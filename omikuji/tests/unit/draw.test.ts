import { describe, expect, it } from "vitest";
import { drawOmikuji } from "@/lib/draw";
import { pickWeighted, randomInt, type Uint32Source } from "@/lib/random";
import type { OmikujiData } from "@/lib/types";
import fortunes from "@/data/fortunes.json";
import poems from "@/data/poems.json";
import traditional from "@/data/traditional-items.json";
import original from "@/data/original-items.json";
import animals from "@/data/guardian-animals.json";
import extras from "@/data/extras.json";

const data = { fortunes, poems, traditional, original, animals, extras } as unknown as OmikujiData;

describe("randomInt", () => {
  it("範囲内の整数を返す", () => {
    for (const n of [1, 2, 3, 7, 47, 100]) {
      for (let i = 0; i < 2000; i++) {
        const v = randomInt(n);
        expect(Number.isInteger(v) && v >= 0 && v < n).toBe(true);
      }
    }
  });

  it("剰余の偏りが出る値を棄却する", () => {
    // n=3 のとき 2^32 - (2^32 % 3) 以上は棄却されるはず
    const seq = [0xffff_ffff, 5];
    const rng: Uint32Source = () => seq.shift()!;
    expect(randomInt(3, rng)).toBe(5 % 3);
    expect(seq).toHaveLength(0);
  });

  it("不正な n は例外", () => {
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(1.5)).toThrow();
  });
});

describe("抽選確率 (大量シミュレーション)", () => {
  it("運勢の出現率が weights と一致する (100 万回, 許容 ±0.3pt)", () => {
    const N = 1_000_000;
    const counts = new Map<string, number>();
    for (let i = 0; i < N; i++) {
      const f = pickWeighted(fortunes);
      counts.set(f.id, (counts.get(f.id) ?? 0) + 1);
    }
    for (const f of fortunes) {
      const pct = ((counts.get(f.id) ?? 0) / N) * 100;
      expect(Math.abs(pct - f.weight), `${f.id}: ${pct.toFixed(2)}%`).toBeLessThan(0.3);
    }
  });

  it("配列順で判定する (境界値)", () => {
    const at = (x: number) => pickWeighted(fortunes, () => x).id;
    expect(at(0)).toBe("daikichi");
    expect(at(14)).toBe("daikichi");
    expect(at(15)).toBe("chukichi");
    expect(at(96)).toBe("kyo");
    expect(at(97)).toBe("daikyo");
    expect(at(99)).toBe("daikyo");
  });
});

describe("drawOmikuji", () => {
  it("全項目がそろい、 運勢と整合する", () => {
    for (let i = 0; i < 500; i++) {
      const r = drawOmikuji(data, new Date("2027-01-01T09:00:00+09:00"));
      expect(r.year).toBe(2027);
      expect(r.poem.fortuneId).toBe(r.fortune.id);
      expect(r.poem.lines).toHaveLength(5);
      expect(r.traditional).toHaveLength(15);
      r.traditional.forEach((t, idx) => {
        const src = traditional[idx];
        expect(t.label).toBe(src.label);
        expect(src.byFortune[r.fortune.id as keyof typeof src.byFortune]).toContain(t.text);
      });
      expect(r.original).toHaveLength(8);
      r.original.forEach((o, idx) => expect(original[idx].options).toContain(o.value));
      expect(extras.missions).toContain(r.mission);
      expect(extras.titles).toContain(r.title);
      expect(animals.map((a) => a.id)).toContain(r.animal.id);
    }
  });

  it("結果は不変 (凍結されている)", () => {
    const r = drawOmikuji(data);
    expect(Object.isFrozen(r)).toBe(true);
    expect(Object.isFrozen(r.traditional[0])).toBe(true);
    expect(() => {
      (r as { mission: string }).mission = "x";
    }).toThrow();
  });

  it("全 70 首・全 20 動物・全候補が出うる", () => {
    const seenPoems = new Set<string>();
    const seenAnimals = new Set<string>();
    const seenTrad = new Set<string>();
    for (let i = 0; i < 30_000; i++) {
      const r = drawOmikuji(data);
      seenPoems.add(r.poem.id);
      seenAnimals.add(r.animal.id);
      r.traditional.forEach((t) => seenTrad.add(`${t.id}:${t.text}`));
    }
    expect(seenPoems.size).toBe(70);
    expect(seenAnimals.size).toBe(20);
    expect(seenTrad.size).toBe(315);
  });

  it("結果は JSON で保存・復元できる", () => {
    const r = drawOmikuji(data);
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });
});
