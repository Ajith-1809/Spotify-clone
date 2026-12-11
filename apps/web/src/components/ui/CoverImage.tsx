"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { clearCoverCooldown, isCoverCoolingDown, markCoverGivenUp } from "../../lib/coverCooldown";
import { safeArtwork } from "../../lib/artwork";

/**
 * Back-off between attempts. The image CDN answers 429 (or an error page
 * Chrome blocks as ORB) when it throttles, so later attempts wait longer; the
 * cache-busting query makes each attempt a fresh request instead of the
 * browser's cached failure. Once the last delay has run out the caller's
 * placeholder takes over and the URL goes into a short cooldown.
 */
const RETRY_DELAYS_MS = [1000, 3000, 8000, 20000, 45000];

function retryUrl(src: string, attempt: number): string {
  if (attempt === 0) return src;
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}coverRetry=${attempt}`;
}

export interface CoverImageProps {
  src: string;
  className?: string;
  alt?: string;
  /** Rendered in place of the image once every attempt has failed. */
  fallback?: ReactNode;
  /** Called when the image gives up, for callers that style the element around it. */
  onGiveUp?: () => void;
  /** Called when an image is decoded, including after a later retry succeeds. */
  onLoad?: () => void;
}

/**
 * Cover image that retries a throttled/failed load with back-off and a
 * cache-busting parameter. It stays hidden until decoded and shows `fallback`
 * after the last attempt, remembering the failure for a short while so a
 * remount does not replay the ladder. While it has given up, coming back online
 * or focusing the window buys it one more attempt.
 */
export function CoverImage({
  src: rawSrc,
  className,
  alt = "",
  fallback = null,
  onGiveUp,
  onLoad,
}: CoverImageProps) {
  // Artwork only ever comes from our API: a URL on another host is replaced by
  // the caller's placeholder, so the page never points at the catalogue.
  const src = safeArtwork(rawSrc);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // This URL gave up recently, here or in another card: do not request it again yet.
  const [coolingDown, setCoolingDown] = useState(() => (src ? isCoverCoolingDown(src) : false));
  // The retry after giving up is a single attempt rather than a whole new ladder.
  const [singleShot, setSingleShot] = useState(false);
  // Back-off is pointless while the tab is hidden; see the timer effect below.
  const [hidden, setHidden] = useState(
    () => typeof document !== "undefined" && document.visibilityState === "hidden",
  );
  const imgRef = useRef<HTMLImageElement>(null);
  const onGiveUpRef = useRef(onGiveUp);
  const onLoadRef = useRef(onLoad);
  const retriedAfterGiveUpRef = useRef(false);

  const attemptsLeft = singleShot ? 0 : RETRY_DELAYS_MS.length;
  const gaveUp = coolingDown || (failed && attempt >= attemptsLeft);

  useEffect(() => {
    onGiveUpRef.current = onGiveUp;
  }, [onGiveUp]);

  useEffect(() => {
    onLoadRef.current = onLoad;
  }, [onLoad]);

  useEffect(() => {
    const sync = () => setHidden(document.visibilityState === "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  // A different cover URL starts a fresh set of attempts; the cooldown follows
  // the URL, so a cover that just gave up elsewhere still starts given up.
  useEffect(() => {
    setAttempt(0);
    setFailed(false);
    setLoaded(false);
    setCoolingDown(src ? isCoverCoolingDown(src) : false);
    setSingleShot(false);
    retriedAfterGiveUpRef.current = false;
  }, [src]);

  // An image can fail while the page is still hydrating, before React attaches
  // onError, so detect an already-broken image when this attempt renders.
  useEffect(() => {
    const element = imgRef.current;
    if (element && element.complete && element.naturalWidth === 0) {
      setFailed(true);
    }
  }, [attempt, src]);

  // Paused while the tab is hidden: a cover nobody is looking at should not
  // spend requests in the background. Visible again means the current step's
  // delay starts over, which keeps the ladder strictly slower, never faster.
  useEffect(() => {
    if (!failed || hidden || !src) return;

    if (attempt >= attemptsLeft) {
      markCoverGivenUp(src);
      setCoolingDown(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setFailed(false);
      setAttempt((value) => value + 1);
    }, RETRY_DELAYS_MS[attempt]);

    return () => window.clearTimeout(timer);
  }, [attempt, attemptsLeft, failed, hidden, src]);

  // Tell the caller as soon as the placeholder is what's on screen, so a card
  // can restore its padding and show its own label.
  useEffect(() => {
    if (gaveUp) onGiveUpRef.current?.();
  }, [gaveUp]);

  // One more chance for a cover that gave up: a short throttling spell ends when
  // the network returns or the user comes back to the window. A single attempt,
  // once per URL and mount, so nothing is polled and failures cannot pile up.
  useEffect(() => {
    if (!gaveUp || retriedAfterGiveUpRef.current || !src) return;

    const retry = () => {
      retriedAfterGiveUpRef.current = true;
      clearCoverCooldown(src);
      setCoolingDown(false);
      setSingleShot(true);
      setAttempt(0);
      setFailed(false);
      setLoaded(false);
    };

    window.addEventListener("online", retry, { once: true });
    window.addEventListener("focus", retry, { once: true });
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("focus", retry);
    };
  }, [gaveUp, src]);

  if (!src || gaveUp) return <>{fallback}</>;

  return (
    <img
      ref={imgRef}
      className={className}
      src={retryUrl(src, attempt)}
      alt={alt}
      loading="lazy"
      onLoad={() => {
        setLoaded(true);
        setFailed(false);
        if (src) clearCoverCooldown(src);
        onLoadRef.current?.();
      }}
      onError={() => setFailed(true)}
      style={{ visibility: loaded ? "visible" : "hidden" }}
    />
  );
}
