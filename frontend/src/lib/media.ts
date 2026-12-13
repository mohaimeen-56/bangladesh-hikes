import manifest from "../data/media-manifest.json";

export interface MediaRef {
  id: string;
  kind: "photo" | "video" | "poster";
  src: string;
  srcSmall: string;
  w: number;
  h: number;
}

const BEYOND: MediaRef[] = ["nepal", "tibet", "mongolia", "europe"].map((place) => ({
  id: `beyond-${place}`,
  kind: "poster",
  src: `/media/beyond/${place}.svg`,
  srcSmall: `/media/beyond/${place}.svg`,
  w: 900,
  h: 1200,
}));

const INDEX = new Map<string, MediaRef>([...(manifest as MediaRef[]), ...BEYOND].map((m) => [m.id, m]));

const FALLBACK: MediaRef = {
  id: "fallback",
  kind: "photo",
  src: "/media/photos/cloud-sea.webp",
  srcSmall: "/media/photos/cloud-sea-sm.webp",
  w: 1600,
  h: 1600,
};

export function media(key: string): MediaRef {
  return INDEX.get(key) ?? FALLBACK;
}

/** Still image for any key: videos fall back to their poster frame. */
export function still(key: string): { src: string; srcSmall: string; w: number; h: number } {
  const m = media(key);
  if (m.kind === "video") return { src: m.srcSmall, srcSmall: m.srcSmall, w: m.w, h: m.h };
  return m;
}
