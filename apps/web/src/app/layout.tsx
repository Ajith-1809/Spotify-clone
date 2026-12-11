import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Sidebar } from "../components/shell/Sidebar";
import { PlayerBar } from "../components/player/PlayerBar";
import { AudioEngine } from "../components/player/AudioEngine";

export const metadata: Metadata = {
  title: "Spotify - Web Player",
  description: "A Spotify-style music player with search, playlists and autoplay.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <div className="shell">
            <Sidebar />
            <div className="main-view">{children}</div>
            <PlayerBar />
            <AudioEngine />
          </div>
        </Providers>
      </body>
    </html>
  );
}
