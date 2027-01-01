import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { S } from "@/lib/strings";
import "./globals.css";

export const metadata: Metadata = {
  title: S.appTitle,
  description: S.metaDescription,
  icons: { icon: "favicon.svg" },
  openGraph: { title: S.appTitle, description: S.metaDescription, type: "website" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F3ECE2",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
