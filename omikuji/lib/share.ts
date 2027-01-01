export type ShareOutcome = "shared" | "cancelled" | "needs-gesture" | "unsupported";

export function fileName(year: number, fortuneId: string) {
  return `omikuji-${year}-${fortuneId}.png`;
}

export function canShareFile(file: File): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  );
}

/** ネイティブ共有シートを開く。 SNS への投稿自体はユーザーが選ぶ */
export async function shareFile(file: File, text: string, url: string): Promise<ShareOutcome> {
  if (!canShareFile(file)) return "unsupported";
  try {
    await navigator.share({ files: [file], text, url: url || undefined });
    return "shared";
  } catch (err) {
    const name = (err as DOMException)?.name;
    if (name === "AbortError") return "cancelled";
    // 画像生成の待ちでユーザー操作の有効期限が切れた場合
    if (name === "NotAllowedError") return "needs-gesture";
    throw err;
  }
}

/**
 * 写真アプリに入れる保存方法を使えるか。 Web ページからカメラロールへ直接は書き込めないため、
 * スマホでは画像だけを共有シートに渡し、 「画像を保存」 (iPhone) / 「写真に保存」 等を選んでもらう。
 * PC はふつうのダウンロード。
 */
export function canSaveToPhotos(file: File): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches &&
    canShareFile(file)
  );
}

/** 画像だけを共有シートに渡す (文や URL を付けると iPhone で「画像を保存」が出ないことがある) */
export async function saveViaShareSheet(file: File): Promise<ShareOutcome> {
  if (!canShareFile(file)) return "unsupported";
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (err) {
    const name = (err as DOMException)?.name;
    if (name === "AbortError") return "cancelled";
    if (name === "NotAllowedError") return "needs-gesture";
    throw err;
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** 公開 URL。 確定したら NEXT_PUBLIC_SITE_URL に設定する。 未設定なら今開いている URL */
export function siteUrl(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env;
  if (typeof location === "undefined") return "";
  return location.origin + location.pathname;
}
