import type { ImgHTMLAttributes } from "react";

import { media, still } from "../lib/media";

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "width" | "height"> {
  id: string;
  alt: string;
  priority?: boolean;
}

/** Responsive image for a media-manifest key. Videos render their poster frame. */
export function Img({ id, alt, priority = false, sizes = "100vw", ...rest }: Props) {
  const m = still(id);
  const isPhoto = media(id).kind === "photo";
  return (
    <img
      src={isPhoto ? m.srcSmall : m.src}
      srcSet={isPhoto ? `${m.srcSmall} 800w, ${m.src} 1600w` : undefined}
      sizes={isPhoto ? sizes : undefined}
      width={m.w}
      height={m.h}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      {...rest}
    />
  );
}
