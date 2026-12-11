import { TopBar } from "../../components/shell/TopBar";
import { PlaylistCard } from "../../components/cards/PlaylistCard";
import { PLAYLISTS } from "../../lib/playlists";

export default function LibraryPage() {
  return (
    <>
      <TopBar />
      <section className="section">
        <h1 className="section-title" style={{ margin: "0 0 16px", fontSize: "2rem" }}>Your Library</h1>

        <div className="card-grid">
          {PLAYLISTS.map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </div>
      </section>
    </>
  );
}
