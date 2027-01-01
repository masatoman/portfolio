"use client";

import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { animalImages } from "@/lib/animalImages";
import { S } from "@/lib/strings";
import type { OmikujiResult } from "@/lib/types";
import { FortuneEffect } from "./Confetti";
import { SprigPair } from "./Sprig";

type ImageState =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "message"; text: string }
  | { kind: "error" };

/** 結果確定後、 守護動物の画像 1 枚だけを decode まで準備する */
export function preloadAnimal(animalId: string): Promise<void> {
  const src = animalImages[animalId];
  if (!src) return Promise.resolve();
  const img = new Image();
  img.src = src;
  return img.decode().catch(() => undefined);
}

export default function ResultView({
  result,
  onAgain,
  animate,
}: {
  result: OmikujiResult;
  onAgain: () => void;
  animate: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const blobRef = useRef<Promise<Blob> | null>(null);
  const [state, setState] = useState<ImageState>({ kind: "idle" });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const animalSrc = animalImages[result.animal.id];

  // 結果画面は運勢から見せる
  useEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  /** 保存と共有で同じ Blob を使い回す (結果は変えない) */
  const getBlob = useCallback(() => {
    blobRef.current ??= (async () => {
      const [{ waitForFonts }, { renderResultPng }, { siteUrl }] = await Promise.all([
        import("@/lib/fonts"),
        import("@/lib/renderImage"),
        import("@/lib/share"),
      ]);
      await waitForFonts(3000);
      return renderResultPng(result, { animalSrc, siteUrl: siteUrl() });
    })().catch((err) => {
      blobRef.current = null; // 再試行できるように
      throw err;
    });
    return blobRef.current;
  }, [result, animalSrc]);

  // 共有ボタンを押した時点で Blob ができていれば、 ユーザー操作の有効期限内に共有シートを開ける
  useEffect(() => {
    const id = window.setTimeout(() => {
      getBlob().catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [getBlob]);

  const busy = state.kind === "preparing";

  // スマホで共有シート経由の保存ができる端末だけ、 操作の案内を出す
  const [photoHint, setPhotoHint] = useState(false);
  useEffect(() => {
    void import("@/lib/share").then((m) =>
      setPhotoHint(m.canSaveToPhotos(new File([new Uint8Array(8)], "check.png", { type: "image/png" }))),
    );
  }, []);

  const onSave = async () => {
    if (busy) return;
    setState({ kind: "preparing" });
    try {
      const blob = await getBlob();
      const share = await import("@/lib/share");
      const name = share.fileName(result.year, result.fortune.id);
      const file = new File([blob], name, { type: "image/png" });
      if (share.canSaveToPhotos(file)) {
        // スマホ: 共有シートの「画像を保存」で写真アプリへ
        const outcome = await share.saveViaShareSheet(file);
        if (outcome === "needs-gesture") setState({ kind: "message", text: S.savePrompt });
        else if (outcome === "unsupported") {
          share.downloadBlob(blob, name);
          setState({ kind: "message", text: S.saved });
        } else setState({ kind: "idle" });
        return;
      }
      share.downloadBlob(blob, name);
      setState({ kind: "message", text: S.saved });
    } catch {
      setState({ kind: "error" });
    }
  };

  const onShare = async () => {
    if (busy) return;
    setState({ kind: "preparing" });
    try {
      const blob = await getBlob();
      const share = await import("@/lib/share");
      const name = share.fileName(result.year, result.fortune.id);
      const file = new File([blob], name, { type: "image/png" });
      const url = share.siteUrl();
      const outcome = await share.shareFile(file, S.shareText(result.fortune.name, result.animal.name), url);
      if (outcome === "shared" || outcome === "cancelled") {
        setState({ kind: "idle" });
      } else if (outcome === "needs-gesture") {
        setState({ kind: "message", text: S.sharePrompt });
      } else {
        share.downloadBlob(blob, name);
        const copied = url ? await share.copyText(url) : false;
        setState({ kind: "message", text: copied ? S.linkCopied : S.linkCopyFailed });
      }
    } catch {
      setState({ kind: "error" });
    }
  };

  const actions = (where: "top" | "bottom") => (
    <div className={where === "top" ? "actions" : "actions actions-bottom"}>
      <button type="button" className="btn" onClick={onSave} disabled={busy} data-testid={`save-${where}`}>
        {S.saveImage}
      </button>
      <button type="button" className="btn" onClick={onShare} disabled={busy} data-testid={`share-${where}`}>
        {S.share}
      </button>
      {where === "bottom" && (
        <button type="button" className="btn btn-primary btn-again" onClick={onAgain} data-testid="again">
          {S.again}
        </button>
      )}
    </div>
  );

  // 読み上げは上の 1 か所だけ。 下は長いスクロールの先で見えるようにする表示用
  const status = (live: boolean) => (
    <div className="status" {...(live ? { role: "status", "aria-live": "polite" } : { "aria-hidden": true })}>
      {state.kind === "preparing" && S.preparing}
      {state.kind === "message" && state.text}
      {state.kind === "error" && (
        <span className="status-error">
          {S.saveFailed}
          <button type="button" className="text-btn" onClick={() => setState({ kind: "idle" })}>
            {S.retry}
          </button>
        </span>
      )}
    </div>
  );

  const r = result;
  return (
    <div
      className={`result fx-${animate ? r.fortune.id : "none"}`}
      style={{ "--fortune": r.fortune.color } as CSSProperties}
      data-testid="result"
      data-fortune={r.fortune.id}
    >
      <div className="fx">
        <article className="card" aria-labelledby="fortune-heading">
          <div className="card-inner">
            <header className="card-head">
              <p className="card-kind">
                <SprigPair>{S.resultHeading}</SprigPair>
              </p>
              <h1 id="fortune-heading" className="card-fortune" ref={headingRef} tabIndex={-1}>
                {r.fortune.name}
              </h1>
              <p className="card-reading">
                {r.fortune.reading}　{r.year}
              </p>
              <div className="rule" />
            </header>

            <div className="poem" data-testid="poem">
              {r.poem.lines.map((line, i) => (
                <span key={i} className="poem-line">
                  {line}
                </span>
              ))}
            </div>

            <section className="section" aria-labelledby="oracle-title">
              <h2 id="oracle-title" className="section-title">
                {S.poemHeading}
              </h2>
              <p className="oracle">{r.poem.message}</p>
            </section>

            <section className="section" aria-labelledby="trad-title">
              <h2 id="trad-title" className="section-title">
                {S.traditionalHeading}
              </h2>
              <ul className="rows" data-testid="traditional">
                {r.traditional.map((t) => (
                  <li key={t.id} className="row">
                    <span className="pill">{t.label}</span>
                    <span className="row-text">{t.text}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section" aria-labelledby="fun-title">
              <h2 id="fun-title" className="section-title">
                {S.funHeading}
              </h2>
              <ul className="rows rows-fun" data-testid="original">
                {r.original.map((o) => (
                  <li key={o.id} className="row">
                    <span className="pill">{o.label}</span>
                    <span className="row-text">{o.value}</span>
                  </li>
                ))}
                <li className="row" data-testid="mission">
                  <span className="pill">{S.missionLabel}</span>
                  <span className="row-text">{r.mission}</span>
                </li>
                <li className="row" data-testid="title">
                  <span className="pill">{S.titleLabel}</span>
                  <span className="row-text">{r.title}</span>
                </li>
              </ul>
            </section>

            <section className="guardian" aria-labelledby="guardian-name" data-testid="guardian">
              <p className="guardian-kicker">{S.guardianHeading}</p>
              <h2 id="guardian-name" className="guardian-name">
                <SprigPair size={40}>{r.animal.name}</SprigPair>
              </h2>
              <div className="guardian-figure">
                {!imgFailed && (
                  <img
                    src={animalSrc}
                    alt={S.imageAlt(r.animal.name)}
                    width={200}
                    height={200}
                    decoding="async"
                    className={imgLoaded ? "loaded" : undefined}
                    onLoad={() => setImgLoaded(true)}
                    onError={() => setImgFailed(true)}
                  />
                )}
              </div>
              <p className="guardian-meaning">{S.guardianMeaning(r.animal.meaning)}</p>
              <p className="guardian-message">{r.animal.message}</p>
            </section>
          </div>
        </article>
        {animate && <FortuneEffect fortuneId={r.fortune.id} />}
      </div>
      {actions("bottom")}
      {photoHint && <p className="save-hint">{S.saveHint}</p>}
      {status(true)}
      <p className="disclaimer">{S.disclaimer}</p>
    </div>
  );
}
