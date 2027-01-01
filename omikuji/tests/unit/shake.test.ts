import { describe, expect, it } from "vitest";
import { ShakeDetector, type MotionSample } from "@/lib/shake";

const lin = (t: number, m: number): MotionSample => ({ t, acceleration: { x: m, y: 0, z: 0 } });

/** 60Hz で値列を流し、 complete までの時刻を返す */
function run(det: ShakeDetector, values: number[], hz = 60) {
  const events: { t: number; type: string; count?: number }[] = [];
  values.forEach((v, i) => {
    const t = (i * 1000) / hz;
    const ev = det.push(lin(t, v));
    if (ev.type !== "none") events.push({ t, type: ev.type, count: "count" in ev ? ev.count : undefined });
  });
  return events;
}

/** 振り 1 回 = 0.1 秒だけ強い加速度 → 0.3 秒静か */
const shakeOnce = (peak = 18) => [...Array(6).fill(peak), ...Array(18).fill(0.5)];

describe("ShakeDetector", () => {
  it("適度な振り 3 回で確定する", () => {
    const det = new ShakeDetector();
    const events = run(det, [...shakeOnce(), ...shakeOnce(), ...shakeOnce(), ...shakeOnce()]);
    expect(events.map((e) => e.type)).toEqual(["peak", "peak", "complete"]);
  });

  it("確定後はそれ以上反応しない", () => {
    const det = new ShakeDetector();
    const events = run(det, Array.from({ length: 10 }, () => shakeOnce()).flat());
    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
  });

  it("静止・歩行 (重力除去後 2〜5 m/s²) では発火しない", () => {
    const det = new ShakeDetector();
    const walk = Array.from({ length: 60 * 20 }, (_, i) => 3.5 + 1.5 * Math.sin((i / 60) * Math.PI * 2 * 1.8));
    expect(run(det, [...Array(300).fill(0.2), ...walk])).toEqual([]);
  });

  it("下がりきらない暴れた山は 1 回と数える", () => {
    const det = new ShakeDetector();
    // しきい値付近を上下するが resetThreshold (5) を下回らない
    const noisy = Array.from({ length: 120 }, (_, i) => (i % 4 < 2 ? 20 : 9));
    const events = run(det, noisy);
    expect(events).toEqual([{ t: 0, type: "peak", count: 1 }]);
  });

  it("250ms 以内の山は数えない (デバウンス)", () => {
    const det = new ShakeDetector();
    // 15 → 0 → 15 を 100ms 間隔で
    const values = [15, 0, 0, 0, 0, 0, 15, 0, 0, 0, 0, 0, 15];
    const events = run(det, values, 60);
    expect(events.filter((e) => e.type === "peak")).toHaveLength(1);
  });

  it("3 秒以内に 3 回そろわなければ数え直す", () => {
    const det = new ShakeDetector();
    const slow = [...shakeOnce(), ...Array(60 * 2).fill(0.3)];
    const events = run(det, [...slow, ...slow, ...slow]);
    expect(events.some((e) => e.type === "complete")).toBe(false);
    expect(events.some((e) => e.type === "decay")).toBe(true);
  });

  it("acceleration が null なら重力込みの値からローパスで重力を除く", () => {
    const det = new ShakeDetector();
    const g = (t: number, x: number): MotionSample => ({
      t,
      acceleration: { x: null, y: null, z: null },
      accelerationIncludingGravity: { x, y: 0, z: 9.81 },
    });
    // 静止 (重力だけ) は 0 付近
    for (let i = 0; i < 60; i++) expect(det.push(g(i * 16, 0)).type).toBe("none");
    expect(det.magnitude(g(1000, 0))!).toBeLessThan(0.5);
    // 横に強く振ると山として数える
    expect(det.push(g(1100, 25)).type).toBe("peak");
  });

  it("センサー値が無いときは何もしない", () => {
    const det = new ShakeDetector();
    expect(det.push({ t: 0, acceleration: null, accelerationIncludingGravity: null }).type).toBe("none");
    expect(det.push({ t: 10 }).type).toBe("none");
  });
});
