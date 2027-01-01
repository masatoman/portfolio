"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import boxImage from "@/assets/omikuji-box.webp";
import { S } from "@/lib/strings";
import { Sprig } from "./Sprig";
import type { OmikujiResult } from "@/lib/types";
import { detectMotionSupport, requestMotionPermission, useShake, type MotionSupport } from "@/lib/useShake";

// 結果画面は初回描画に不要なので別チャンク
const loadResultView = () => import("./ResultView");
const ResultView = dynamic(loadResultView, { ssr: false });

/** idle → armed (センサー購読中) → shaking → drawing → result */
type Phase = "idle" | "armed" | "shaking" | "drawing" | "result";

const REVEAL_MS = 1300;
const BUILD_YEAR = new Date().getFullYear();

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function onIdle(fn: () => void, timeout = 2000) {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout });
  else window.setTimeout(fn, 200);
}

export default function OmikujiApp() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [motion, setMotion] = useState<MotionSupport>("unsupported");
  const [touch, setTouch] = useState(true);
  const [shakeCount, setShakeCount] = useState(0);
  const [wiggle, setWiggle] = useState<{ level: 1 | 2; key: number } | null>(null);
  const [result, setResult] = useState<OmikujiResult | null>(null);
  const [animate, setAnimate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [year, setYear] = useState(BUILD_YEAR);
  const drawingRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // 端末の現在年。 日付をまたいで復帰したときも更新する
  useEffect(() => {
    const update = () => setYear(new Date().getFullYear());
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    const support = detectMotionSupport();
    setMotion(support);
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    if (support === "available") setPhase("armed");
    try {
      setMuted(localStorage.getItem("omikuji:sound") !== "on");
    } catch {
      /* 保存できない環境ではミュートのまま */
    }

    // 初回描画のあとで、 低優先度でフォント・抽選データ・結果画面を取りに行く
    const start = () =>
      onIdle(() => {
        void import("@/lib/fonts").then((m) => m.loadFonts());
        void import("@/lib/data").then((m) => m.loadData()).catch(() => undefined);
        void import("@/lib/draw").catch(() => undefined);
        void loadResultView();
      });
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
  }, []);

  const startDraw = useCallback(async () => {
    if (drawingRef.current) return; // 連打・振りとタップの重複は 1 回だけ
    drawingRef.current = true;
    setError(null);
    try {
      const [{ loadData }, { drawOmikuji }, view] = await Promise.all([
        import("@/lib/data"),
        import("@/lib/draw"),
        loadResultView(),
      ]);
      const drawn = drawOmikuji(await loadData());
      void view.preloadAnimal(drawn.animal.id);
      const reduce = prefersReducedMotion();
      setAnimate(!reduce);
      setResult(drawn);
      if (!mutedRef.current) void import("@/lib/sound").then((m) => m.playTone("open"));
      if (reduce) {
        setPhase("result");
      } else {
        setPhase("drawing");
        window.setTimeout(() => setPhase("result"), REVEAL_MS);
      }
    } catch {
      drawingRef.current = false;
      setError(S.dataFailed);
      setPhase(motion === "available" || motion === "granted" ? "armed" : "idle");
    }
  }, [motion]);

  const onPeak = useCallback((count: number) => {
    setShakeCount(count);
    setPhase((p) => (p === "armed" && count > 0 ? "shaking" : p === "shaking" && count === 0 ? "armed" : p));
    if (count > 0) {
      setWiggle({ level: count >= 2 ? 2 : 1, key: Date.now() });
      if (count >= 2 && !mutedRef.current) void import("@/lib/sound").then((m) => m.playTone("shake"));
    }
  }, []);

  useShake({
    enabled: (phase === "armed" || phase === "shaking") && (motion === "available" || motion === "granted"),
    onPeak,
    onComplete: startDraw,
  });

  const enableShake = async () => {
    void import("@/lib/sound").then((m) => m.unlockAudio());
    const res = await requestMotionPermission();
    if (res === "granted") {
      setMotion("granted");
      setPhase("armed");
      setNotice(null);
    } else {
      setMotion("denied");
      setNotice(S.shakePermissionDenied);
    }
  };

  const onTap = () => {
    if (!mutedRef.current) void import("@/lib/sound").then((m) => m.unlockAudio());
    void startDraw();
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    if (!next) void import("@/lib/sound").then((m) => m.unlockAudio());
    try {
      localStorage.setItem("omikuji:sound", next ? "off" : "on");
    } catch {
      /* noop */
    }
  };

  const again = useCallback(() => {
    drawingRef.current = false;
    setResult(null);
    setShakeCount(0);
    setWiggle(null);
    setPhase(motion === "available" || motion === "granted" ? "armed" : "idle");
    window.scrollTo(0, 0);
  }, [motion]);

  if (phase === "result" && result) {
    return (
      <main className="shell">
        <ResultView result={result} onAgain={again} animate={animate} />
        <Footer />
      </main>
    );
  }

  const drawing = phase === "drawing";
  const listening = motion === "available" || motion === "granted";
  const hint = drawing
    ? S.drawing
    : phase === "shaking"
      ? S.shakeCount(shakeCount)
      : touch && motion !== "unsupported" && motion !== "denied"
        ? S.shakeHint
        : S.shakeHintNoSensor;

  return (
    <main className="shell">
      <section className={`top${drawing ? " draw" : ""}`} aria-labelledby="app-title" data-phase={phase}>
        <div className="top-ornament" aria-hidden="true">
          <Sprig flip />
          <Sprig />
        </div>
        <h1 id="app-title" className="top-title">
          {S.appTitle}
        </h1>
        <p className="top-year" data-testid="year">
          {year}
        </p>
        <div className="stage">
          <Sprig className="stage-sprig stage-sprig-left" flip />
          <Sprig className="stage-sprig stage-sprig-right" />
          <img
            key={wiggle?.key ?? 0}
            src={boxImage.src}
            width={308}
            height={308}
            alt={S.boxAlt}
            fetchPriority="high"
            decoding="async"
            className={`box${wiggle && !drawing ? ` wiggle-${wiggle.level}` : ""}`}
          />
          {drawing && result && (
            <>
              <span className="stick" aria-hidden="true" />
              <div className="paper" style={{ boxShadow: `inset 0 0 0 6px #fffcf6, inset 0 0 0 8px ${result.fortune.color}` }}>
                <span className="paper-fortune">{result.fortune.name}</span>
              </div>
            </>
          )}
        </div>
        <p className="hint" aria-live="polite">
          {hint}
        </p>
        {(notice || error) && (
          <p className="hint-sub" role="alert">
            {error ?? notice}
          </p>
        )}
        <div className="top-actions">
          {motion === "needs-permission" && !drawing && (
            <button type="button" className="btn" onClick={enableShake} data-testid="enable-shake">
              {S.enableShake}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={onTap}
            disabled={drawing}
            aria-disabled={drawing}
            data-testid="draw"
            data-listening={listening}
          >
            {S.tapToDraw}
          </button>
        </div>
        <div className="top-links">
          <button type="button" className="text-btn" aria-expanded={helpOpen} onClick={() => setHelpOpen((o) => !o)}>
            {helpOpen ? S.helpClose : S.help}
          </button>
          <button type="button" className="text-btn" aria-pressed={!muted} onClick={toggleSound} data-testid="sound">
            {muted ? S.soundOff : S.soundOn}
          </button>
        </div>
        {helpOpen && (
          <div className="help">
            <ul>
              {S.helpBody.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <Footer />
    </main>
  );
}

function Footer() {
  return (
    <p className="footnote">
      {S.footerNote}
      {" / "}
      <a href="licenses/Yomogi-OFL.txt">Yomogi</a>
      {" · "}
      <a href="licenses/MochiyPopOne-OFL.txt">Mochiy Pop One</a>
    </p>
  );
}
