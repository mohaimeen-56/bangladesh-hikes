import { useCallback, useEffect, useRef } from "react";

import type { MediaItem } from "../lib/types";

interface Props {
  items: MediaItem[];
  index: number | null;
  onChange: (index: number | null) => void;
}

/** Full-screen viewer on a native <dialog>: focus trap, Escape to close, arrow keys to move. */
export function Lightbox({ items, index, onChange }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = index === null ? null : items[index];

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
  }, [item]);

  // Keep the page behind the viewer from scrolling while it's open.
  const isOpen = item !== null;
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  const move = useCallback(
    (step: number) => {
      if (index === null) return;
      onChange((index + step + items.length) % items.length);
    },
    [index, items.length, onChange],
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, move]);

  return (
    <dialog
      ref={ref}
      className="lightbox"
      aria-label={item?.title ?? "Photo viewer"}
      onClose={() => onChange(null)}
      onClick={(e) => e.target === ref.current && onChange(null)}
    >
      {item && (
        <>
          <figure className="lightbox-figure">
            {item.kind === "video" ? (
              <video src={item.src} poster={item.src_small} controls autoPlay muted playsInline />
            ) : (
              <img src={item.src} alt={item.caption || item.title} width={item.width} height={item.height} />
            )}
            <figcaption>
              <strong>{item.title}</strong>
              {item.caption && <span> {item.caption}</span>}
              <span className="lightbox-count">
                {(index ?? 0) + 1} of {items.length}
              </span>
            </figcaption>
          </figure>
          <button type="button" className="lightbox-btn lightbox-prev" onClick={() => move(-1)} aria-label="Previous">
            ‹
          </button>
          <button type="button" className="lightbox-btn lightbox-next" onClick={() => move(1)} aria-label="Next">
            ›
          </button>
          <button type="button" className="lightbox-btn lightbox-close" onClick={() => onChange(null)} aria-label="Close">
            ×
          </button>
        </>
      )}
    </dialog>
  );
}
