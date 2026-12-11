"use client";

import { useState } from "react";
import { trackArtwork } from "../../lib/artwork";

/**
 * Cover art for a track, through the API image proxy. A track the proxy has no
 * artwork for shows the first letter of its title, the same way the cards do,
 * instead of a blank or broken tile.
 */
export function TrackArt({
  id,
  title,
  className,
}: {
  id: string;
  title: string;
  className?: string;
}) {
  // The id is kept with the failure, so the next track in the bar loads its
  // own cover instead of inheriting the letter of a broken one.
  const [failedId, setFailedId] = useState<string | null>(null);

  if (failedId === id) {
    return (
      <span className={className ? `${className} art-letter` : "art-letter"} aria-hidden="true">
        {title.slice(0, 1)}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={trackArtwork(id)}
      alt=""
      loading="lazy"
      onError={() => setFailedId(id)}
    />
  );
}
