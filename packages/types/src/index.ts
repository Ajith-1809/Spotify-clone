export interface Track {
  id: string;
  title: string;
  artists: Artist[];
  album: Album | null;
  durationSec: number;
  thumbnail: string;
  explicit: boolean;

}

export interface Album {
  id: string;
  title: string;
  artists: Artist[];
  thumbnail: string;
  releaseYear?: number;
  trackCount: number;
  explicit: boolean;

}

export interface Artist {
  id: string;
  name: string;
  thumbnail: string;
  followers?: number;

}

export interface Playlist {
  id: string;
  title: string;
  description?: string;
  owner?: string;
  thumbnail: string;
  trackCount: number;
  collaborative: boolean;

}

export interface SearchResult<T> {
  items: T[];
  hasMore: boolean;
  nextCursor?: string;
}

export type HomeShelfKind =
  | "quickPick"
  | "trending"
  | "moods"
  | "recentlyPlayed"
  | "madeForYou"
  | "topCharts";

export interface HomeShelf {
  kind: HomeShelfKind;
  title: string;
  items: Track[];
}

export type ProviderId = "ytmusic" | "yt-dlp" | "piped";

export interface SearchQuery {
  q: string;
  type: "song" | "album" | "artist" | "playlist";
}
