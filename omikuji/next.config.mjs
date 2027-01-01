import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 静的配信 (out/) 前提。 サーバー機能は使わない
  output: "export",
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  // 親リポジトリ (portfolio) の lockfile を workspace root と誤認しないよう固定
  outputFileTracingRoot: root,
};

export default nextConfig;
