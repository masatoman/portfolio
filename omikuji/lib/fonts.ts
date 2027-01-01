import manifest from "./fonts.generated.json";

const FACES = [
  { css: '400 16px "Mochiy Pop One"', text: manifest.mochiy.chars },
  { css: '400 16px "Yomogi"', text: manifest.yomogi.chars },
] as const;

let loading: Promise<boolean> | null = null;

/** フォントを読み込み、 成功したら html.fonts-ready を付けて Webフォントへ切り替える */
export function loadFonts(): Promise<boolean> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve(false);
  loading ??= Promise.all(FACES.map((f) => document.fonts.load(f.css, f.text)))
    .then((faces) => {
      const ok = faces.every((list) => list.length > 0);
      if (ok) document.documentElement.classList.add("fonts-ready");
      return ok;
    })
    .catch(() => {
      loading = null;
      return false;
    });
  return loading;
}

/** 上限付きで待つ。 間に合わなければフォールバックのまま進む */
export function waitForFonts(timeoutMs: number): Promise<boolean> {
  return Promise.race([loadFonts(), new Promise<boolean>((r) => setTimeout(() => r(false), timeoutMs))]);
}

export function fontsReady(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("fonts-ready");
}
