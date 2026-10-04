// The root layout wraps EVERY page. Things here (nav, starfield, smooth scroll)
// render once and persist while you navigate between pages.
import type { Metadata } from "next";
// Fonts are installed from npm (@fontsource) so they're bundled with the site:
// works offline, no request to Google, no build-time network needed.
import "@fontsource/unbounded/700.css";
import "@fontsource/unbounded/900.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";
import SmoothScroll from "@/components/SmoothScroll";
import Nav from "@/components/Nav";
import Starfield from "@/components/Starfield";
import CursorGlow from "@/components/CursorGlow";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Cosmopoly — Own the Galaxy",
  description: "A 3D, cosmic-themed Monopoly you can play online with friends or AI rivals.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SmoothScroll>
          <Starfield />
          <CursorGlow />
          <Nav />
          {/* zIndex 2 keeps page content above the starfield (0) and cursor glow (1) */}
          <main style={{ position: "relative", zIndex: 2 }}>{children}</main>
          <Footer />
          <div className="grain" />
        </SmoothScroll>
      </body>
    </html>
  );
}
