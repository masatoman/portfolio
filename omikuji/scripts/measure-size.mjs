// out/ の初回表示に必要な転送量 (gzip 圧縮後) を、 実際にブラウザが取得したリクエストから計測する
import { chromium } from "playwright";
import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const base = process.env.BASE_URL ?? "http://localhost:4321/";
const outDir = new URL("../out/", import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Network.enable");
// Fast 4G 相当 (下り 9Mbps / RTT 170ms) で計測
await cdp.send("Network.emulateNetworkConditions", {
  offline: false, latency: 170, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8,
});
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

const reqs = [];
page.on("requestfinished", (r) => reqs.push({ url: r.url(), type: r.resourceType(), phase: loaded ? "after-load" : "initial" }));
let loaded = false;
await page.addInitScript(() => {
  window.__cls = 0; window.__lcp = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
});
await page.goto(base, { waitUntil: "load" });
loaded = true;
await page.waitForTimeout(4000); // 低優先度の先読み (フォント・データ・結果画面) を待つ
const { lcp, cls } = await page.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls }));
await browser.close();

async function sizeOf(url) {
  const path = new URL(url).pathname;
  const file = join(outDir, path.endsWith("/") ? path + "index.html" : path);
  const buf = await readFile(file);
  return /\.(html|js|css|json|svg|txt)$/.test(file) ? gzipSync(buf, { level: 9 }).length : buf.length;
}
const rows = [];
for (const r of reqs) rows.push({ ...r, bytes: await sizeOf(r.url).catch(() => 0) });
const kb = (n) => (n / 1024).toFixed(1) + " KB";
const sum = (f) => rows.filter(f).reduce((s, r) => s + r.bytes, 0);
console.log("== 初回表示 (load まで) ==");
for (const r of rows.filter((r) => r.phase === "initial")) console.log(kb(r.bytes).padStart(9), r.type.padEnd(10), new URL(r.url).pathname);
console.log("== 初回描画後の先読み ==");
for (const r of rows.filter((r) => r.phase !== "initial")) console.log(kb(r.bytes).padStart(9), r.type.padEnd(10), new URL(r.url).pathname);
console.log(`初回転送量 (圧縮後): ${kb(sum((r) => r.phase === "initial"))}  目標 200 KB 以下`);
console.log(`先読み合計: ${kb(sum((r) => r.phase !== "initial"))}  うちフォント ${kb(sum((r) => r.type === "font"))}`);
console.log(`LCP: ${Math.round(lcp)} ms (Fast 4G + CPU 4x 減速)  CLS: ${cls.toFixed(4)}`);
