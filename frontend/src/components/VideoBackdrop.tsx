import { useEffect, useRef, useState } from "react";

import { media } from "../lib/media";
import { usePrefersReducedMotion } from "../lib/motion";

interface Props {
  id: string;
  label: string;
  className?: string;
}

/** Muted, looping background video with a visible pause control. Pauses off-screen. */
export function VideoBackdrop({ id, label, className = "" }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();
  const [paused, setPaused] = useState(reduced);
  const m = media(id);

  useEffect(() => setPaused(reduced), [reduced]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (paused) {
      video.pause();
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void video.play().catch(() => setPaused(true));
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [paused]);

  return (
    <div className={`video-backdrop ${className}`}>
      <video ref={ref} src={m.src} poster={m.srcSmall} muted loop playsInline preload="metadata" aria-label={label} />
      <button
        type="button"
        className="video-toggle"
        onClick={() => setPaused((p) => !p)}
        aria-label={paused ? "Play background video" : "Pause background video"}
      >
        {paused ? (
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5v14l12-7z" fill="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" /></svg>
        )}
      </button>
    </div>
  );
}
