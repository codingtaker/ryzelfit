import { CAPTURE_INSTALL } from "@/components/install-capture";
import { TapMark } from "@/components/tap-mark";
import { ServiceWorker } from "@/components/service-worker";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/texturina";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "RYZELFit",
  description: "Des quêtes de sport chaque jour, prouvées en vidéo et validées par tes amis.",
  appleWebApp: { capable: true, title: "RYZELFit", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0d1b21", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="fr"><body><script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL }} />{children}<ServiceWorker /><TapMark /></body></html>;
}
