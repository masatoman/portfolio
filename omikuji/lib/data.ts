import type { OmikujiData } from "./types";

let cache: Promise<OmikujiData> | null = null;

/** 抽選データは初回描画に不要なので別チャンクで遅延取得する */
export function loadData(): Promise<OmikujiData> {
  cache ??= Promise.all([
    import("@/data/fortunes.json"),
    import("@/data/poems.json"),
    import("@/data/traditional-items.json"),
    import("@/data/original-items.json"),
    import("@/data/guardian-animals.json"),
    import("@/data/extras.json"),
  ])
    .then(([fortunes, poems, traditional, original, animals, extras]) => ({
      fortunes: fortunes.default,
      poems: poems.default,
      traditional: traditional.default,
      original: original.default,
      animals: animals.default,
      extras: extras.default,
    }) as OmikujiData)
    .catch((err) => {
      cache = null; // 失敗時は次の操作で再取得できるように
      throw err;
    });
  return cache;
}
