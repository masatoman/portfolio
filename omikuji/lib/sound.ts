// 効果音は音声ファイルを使わず WebAudio で短く鳴らす。 初期値はミュート
let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** ユーザー操作の中で呼び、 iOS の自動再生制限を解除しておく */
export function unlockAudio() {
  const c = context();
  if (c && c.state === "suspended") void c.resume();
}

export function playTone(kind: "shake" | "open") {
  const c = context();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  const t = c.currentTime;
  osc.type = "triangle";
  osc.frequency.setValueAtTime(kind === "shake" ? 520 : 660, t);
  if (kind === "open") osc.frequency.exponentialRampToValueAtTime(990, t + 0.18);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "shake" ? 0.12 : 0.3));
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.35);
}
