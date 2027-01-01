"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_SHAKE_CONFIG, ShakeDetector, type ShakeConfig } from "./shake";

type PermissionFn = () => Promise<"granted" | "denied" | "default">;

export type MotionSupport =
  /** センサーが無い・HTTPS でない等。 タップのみ */
  | "unsupported"
  /** iOS 13+ など。 ユーザー操作で許可が必要 */
  | "needs-permission"
  /** 許可不要で使える (Android Chrome 等) */
  | "available"
  | "granted"
  | "denied";

function requestPermissionFn(): PermissionFn | null {
  if (typeof window === "undefined" || typeof DeviceMotionEvent === "undefined") return null;
  const fn = (DeviceMotionEvent as unknown as { requestPermission?: PermissionFn }).requestPermission;
  return typeof fn === "function" ? fn.bind(DeviceMotionEvent) : null;
}

export function detectMotionSupport(): MotionSupport {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext || typeof DeviceMotionEvent === "undefined") return "unsupported";
  if (requestPermissionFn()) return "needs-permission";
  return "available";
}

/** 必ずクリック等のユーザー操作の中から呼ぶ */
export async function requestMotionPermission(): Promise<"granted" | "denied"> {
  const fn = requestPermissionFn();
  if (!fn) return "granted";
  try {
    return (await fn()) === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

type Options = {
  enabled: boolean;
  onPeak: (count: number) => void;
  onComplete: () => void;
  config?: ShakeConfig;
};

/**
 * enabled の間だけ devicemotion を購読する。 画面が非表示になったら解除し、
 * 途中まで数えた回数も捨てる (バックグラウンド復帰で意図しない抽選をしない)。
 */
export function useShake({ enabled, onPeak, onComplete, config = DEFAULT_SHAKE_CONFIG }: Options) {
  const handlers = useRef({ onPeak, onComplete });
  handlers.current = { onPeak, onComplete };
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!enabled || !visible || typeof window === "undefined") return;
    const detector = new ShakeDetector(config);
    const listener = (e: DeviceMotionEvent) => {
      const ev = detector.push({
        t: e.timeStamp || performance.now(),
        acceleration: e.acceleration,
        accelerationIncludingGravity: e.accelerationIncludingGravity,
      });
      if (ev.type === "peak" || ev.type === "decay") handlers.current.onPeak(ev.count);
      else if (ev.type === "complete") handlers.current.onComplete();
    };
    window.addEventListener("devicemotion", listener);
    return () => {
      window.removeEventListener("devicemotion", listener);
      handlers.current.onPeak(0);
    };
  }, [enabled, visible, config]);
}
