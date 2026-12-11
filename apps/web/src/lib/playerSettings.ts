import { usePlayer, type RepeatMode } from "../stores/player";
import { readJson, writeJson } from "./storage";

const KEY = "sc_player_settings";
/** Coalesces slider drags into a single write. */
const WRITE_DELAY_MS = 250;

export interface PlayerSettings {
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
}

/** Reads saved settings, ignoring anything missing or malformed. */
export function readPlayerSettings(): PlayerSettings | null {
  const parsed = readJson<Partial<PlayerSettings> | null>(KEY);
  if (!parsed) return null;
  const volume =
    typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
      ? Math.max(0, Math.min(1, parsed.volume))
      : null;
  const repeat: RepeatMode | null =
    parsed.repeat === "off" || parsed.repeat === "all" || parsed.repeat === "one"
      ? parsed.repeat
      : null;
  if (volume === null || repeat === null || typeof parsed.shuffle !== "boolean") return null;
  return { volume, shuffle: parsed.shuffle, repeat };
}

function writePlayerSettings(settings: PlayerSettings): void {
  writeJson(KEY, settings);
}

/**
 * Restores volume/shuffle/repeat after hydration (so server and client markup
 * agree) and keeps them saved as they change. Returns a cleanup function.
 */
export function startPlayerSettingsPersistence(): () => void {
  if (typeof window === "undefined") return () => undefined;

  const saved = readPlayerSettings();
  if (saved) {
    usePlayer.setState({ volume: saved.volume, shuffle: saved.shuffle, repeat: saved.repeat });
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    const { volume, shuffle, repeat } = usePlayer.getState();
    writePlayerSettings({ volume, shuffle, repeat });
  };

  const unsubscribe = usePlayer.subscribe((state, prev) => {
    if (state.volume === prev.volume && state.shuffle === prev.shuffle && state.repeat === prev.repeat) {
      return;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, WRITE_DELAY_MS);
  });

  // Make sure the last change is saved if the tab is closed or backgrounded.
  window.addEventListener("pagehide", flush);

  return () => {
    unsubscribe();
    window.removeEventListener("pagehide", flush);
    flush();
  };
}
