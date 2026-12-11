"use client";

import { useState } from "react";
import { Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume2, Fullscreen, ListMusic, ChevronUp, ChevronDown, X } from "lucide-react";
import { TrackArt } from "../ui/TrackArt";
import { usePlayer } from "../../stores/player";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function PlayerBar() {
  const {
    queue,
    index,
    isPlaying,
    progress,
    volume,
    shuffle,
    repeat,
    playbackError,
    toggle,
    next,
    prev,
    seek,
    setVolume,
    playIndex,
    moveInQueue,
    toggleShuffle,
    cycleRepeat,
    setFullscreen,
    isFullscreen,
  } = usePlayer();
  const track = queue[index] ?? null;
  const [queueOpen, setQueueOpen] = useState(false);
  const duration = track?.durationSec ?? 0;
  const elapsed = duration * progress;
  const artistNames = track?.artists?.map((artist) => artist.name).filter(Boolean).join(", ");
  const controlsDisabled = !track;
  const repeatLabel = repeat === "off" ? "Repeat: off" : repeat === "all" ? "Repeat: all" : "Repeat: one";

  return (
    <>
    <footer className="player-bar">
      <div className="player-track">
        {track ? (
          <>
            <TrackArt id={track.id} title={track.title} className="player-art" />
            <div style={{ minWidth: 0 }}>
              <p className="track-title" style={{ fontSize: "0.875rem" }}>{track.title}</p>
              {playbackError ? (
                <p className="player-error">{playbackError}</p>
              ) : (
                <p className="track-artist">{artistNames || "Unknown artist"}</p>
              )}
            </div>
          </>
        ) : (
          <p className="track-artist">Choose a song to start listening</p>
        )}
      </div>

      <div className="player-controls">
        <div className="player-buttons">
          <button
            type="button"
            className="icon-button"
            onClick={toggleShuffle}
            aria-label={shuffle ? "Shuffle: on" : "Shuffle: off"}
            title={shuffle ? "Shuffle on" : "Shuffle off"}
            aria-pressed={shuffle}
            style={{ color: shuffle ? "var(--accent)" : undefined }}
          >
            <Shuffle size={16} />
          </button>
          <button type="button" className="icon-button" onClick={prev} aria-label="Previous">
            <SkipBack size={18} fill="currentColor" />
          </button>
          <span title={controlsDisabled ? "Choose a song to play" : undefined}>
            <button
              type="button"
              className="play-button"
              onClick={toggle}
              aria-label={isPlaying ? "Pause" : "Play"}
              disabled={controlsDisabled}
            >
              {isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
              )}
            </button>
          </span>
          <button type="button" className="icon-button" onClick={next} aria-label="Next">
            <SkipForward size={18} fill="currentColor" />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={cycleRepeat}
            aria-label={repeatLabel}
            title={repeatLabel}
            aria-pressed={repeat !== "off"}
            style={{ color: repeat !== "off" ? "var(--accent)" : undefined }}
          >
            <Repeat size={16} />
            {repeat !== "off" && (
              <span className="repeat-badge" aria-hidden="true">{repeat === "one" ? "1" : "∞"}</span>
            )}
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setFullscreen(!isFullscreen)}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            <Fullscreen size={16} />
          </button>
        </div>

        <div className="progress-row">
          <span className="time">{formatTime(elapsed)}</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => seek(Number(event.target.value) / 1000)}
            aria-label="Seek"
            style={{ flex: 1 }}
          />
          <span className="time">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="player-right">
        <button
          type="button"
          className="icon-button"
          onClick={() => setQueueOpen(true)}
          aria-label="Queue"
          title="Queue"
        >
          <ListMusic size={16} />
        </button>
        <Volume2 size={16} color="var(--text-secondary)" />
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(event) => setVolume(Number(event.target.value) / 100)}
          aria-label="Volume"
        />
      </div>
    </footer>

      {queueOpen && (
        <div className="queue-overlay" onClick={() => setQueueOpen(false)}>
          <aside className="queue-panel" onClick={(event) => event.stopPropagation()}>
            <div className="queue-header">
              <h3>Queue</h3>
              <button type="button" className="icon-button" onClick={() => setQueueOpen(false)} aria-label="Close queue">
                <X size={16} />
              </button>
            </div>
            {queue.length === 0 ? (
              <p className="queue-empty">Choose a song to start listening.</p>
            ) : (
              <ol className="queue-list">
                {queue.map((track, i) => {
                  const isCurrent = i === index;
                  return (
                    <li
                      key={`${track.id}-${i}`}
                      className={`queue-item${isCurrent ? " is-current" : ""}`}
                    >
                      <button
                        type="button"
                        className="queue-jump"
                        onClick={() => playIndex(i)}
                        aria-label={`Play ${track.title}`}
                      >
                        <span className="queue-index">{i + 1}</span>
                        <TrackArt id={track.id} title={track.title} className="queue-art" />
                        <span className="queue-meta">
                          <span className="queue-title">{track.title}</span>
                          <span className="queue-artist">{track.artists?.map((a) => a.name).filter(Boolean).join(", ") || "Unknown artist"}</span>
                        </span>
                        {isCurrent && <span className="queue-now">Now playing</span>}
                      </button>
                      <div className="queue-reorder">
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => moveInQueue(i, Math.max(0, i - 1))}
                          disabled={i === 0}
                          aria-label={`Move ${track.title} up`}
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => moveInQueue(i, Math.min(queue.length - 1, i + 1))}
                          disabled={i === queue.length - 1}
                          aria-label={`Move ${track.title} down`}
                        >
                          <ChevronDown size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </aside>
        </div>
      )}
    </>
  );
}