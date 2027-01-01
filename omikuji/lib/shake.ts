/**
 * 振り検知のロジック (DOM 非依存)。 useShake から DeviceMotionEvent の値を流し込む。
 *
 * - 重力成分を除いた加速度の大きさを使う。 acceleration があればそれを、 なければ
 *   accelerationIncludingGravity からローパスで重力を推定して差し引く。
 * - しきい値 (試作 12 m/s²) を超えた「山」を 1 回と数える。 値が resetThreshold を
 *   下回るまでは次の山として数えない (暴れたピークを連続カウントしない)。
 * - 山と山の間は debounceMs 以上あける。 windowMs 以内に requiredPeaks 回で確定。
 * 値はすべて実機で要調整 (docs/SHAKE_QA.md)。
 */
export type ShakeConfig = {
  threshold: number;
  resetThreshold: number;
  debounceMs: number;
  windowMs: number;
  requiredPeaks: number;
  gravityAlpha: number;
};

export const DEFAULT_SHAKE_CONFIG: ShakeConfig = {
  threshold: 12,
  resetThreshold: 5,
  debounceMs: 250,
  windowMs: 3000,
  requiredPeaks: 3,
  gravityAlpha: 0.8,
};

export type Vec3 = { x: number | null; y: number | null; z: number | null } | null | undefined;

export type MotionSample = {
  t: number;
  acceleration?: Vec3;
  accelerationIncludingGravity?: Vec3;
};

export type ShakeEvent =
  | { type: "peak"; count: number; magnitude: number }
  | { type: "complete"; count: number }
  /** 窓から外れて数が減った */
  | { type: "decay"; count: number }
  | { type: "none" };

const complete = (v: Vec3): v is { x: number; y: number; z: number } =>
  !!v && [v.x, v.y, v.z].every((n) => typeof n === "number" && Number.isFinite(n));

export class ShakeDetector {
  private peaks: number[] = [];
  private armed = true;
  private lastPeakAt = -Infinity;
  private gravity: { x: number; y: number; z: number } | null = null;
  private done = false;

  constructor(private readonly config: ShakeConfig = DEFAULT_SHAKE_CONFIG) {}

  reset() {
    this.peaks = [];
    this.armed = true;
    this.lastPeakAt = -Infinity;
    this.gravity = null;
    this.done = false;
  }

  get count() {
    return this.peaks.length;
  }

  /** 重力を除いた加速度の大きさ。 センサー値が無ければ null */
  magnitude(sample: MotionSample): number | null {
    if (complete(sample.acceleration)) {
      const a = sample.acceleration;
      return Math.hypot(a.x, a.y, a.z);
    }
    if (complete(sample.accelerationIncludingGravity)) {
      const a = sample.accelerationIncludingGravity;
      const k = this.config.gravityAlpha;
      if (!this.gravity) {
        // 初回は重力だけと見なす (最初の 1 サンプルで誤発火させない)
        this.gravity = { ...a };
        return 0;
      }
      this.gravity = {
        x: k * this.gravity.x + (1 - k) * a.x,
        y: k * this.gravity.y + (1 - k) * a.y,
        z: k * this.gravity.z + (1 - k) * a.z,
      };
      return Math.hypot(a.x - this.gravity.x, a.y - this.gravity.y, a.z - this.gravity.z);
    }
    return null;
  }

  push(sample: MotionSample): ShakeEvent {
    if (this.done) return { type: "none" };
    const m = this.magnitude(sample);
    if (m === null) return { type: "none" };
    const c = this.config;

    // 窓から外れた古い山を捨てる
    const before = this.peaks.length;
    this.peaks = this.peaks.filter((t) => sample.t - t <= c.windowMs);
    const idle: ShakeEvent =
      this.peaks.length < before ? { type: "decay", count: this.peaks.length } : { type: "none" };

    if (!this.armed) {
      if (m < c.resetThreshold) this.armed = true;
      return idle;
    }
    if (m < c.threshold || sample.t - this.lastPeakAt < c.debounceMs) return idle;

    this.armed = false;
    this.lastPeakAt = sample.t;
    this.peaks.push(sample.t);
    if (this.peaks.length >= c.requiredPeaks) {
      this.done = true;
      return { type: "complete", count: this.peaks.length };
    }
    return { type: "peak", count: this.peaks.length, magnitude: m };
  }
}
