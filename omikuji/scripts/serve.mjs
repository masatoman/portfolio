// テスト・計測用の最小静的サーバー (out/ を gzip 付きで配信)。 本番は任意の静的ホスティングでよい
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";

const root = new URL("../out/", import.meta.url).pathname;
const port = Number(process.env.PORT ?? 4321);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
const compressible = new Set([".html", ".js", ".css", ".json", ".svg", ".txt"]);

createServer(async (req, res) => {
  try {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (path.endsWith("/")) path += "index.html";
    let file = join(root, path);
    if (!file.startsWith(root)) throw new Error("outside");
    if (!(await stat(file).catch(() => null))?.isFile()) file += ".html";
    let body = await readFile(file);
    const ext = extname(file);
    const headers = { "content-type": types[ext] ?? "application/octet-stream" };
    if (file.includes("/_next/static/")) headers["cache-control"] = "public, max-age=31536000, immutable";
    if (compressible.has(ext) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
      body = gzipSync(body);
      headers["content-encoding"] = "gzip";
    }
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, () => console.log(`serving out/ on http://localhost:${port}`));
