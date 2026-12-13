import type { ReactNode } from "react";

import { Img } from "./Img";

interface Props {
  mediaId: string;
  title: string;
  lede?: ReactNode;
  brushWord?: string;
  children?: ReactNode;
  position?: string;
}

/** Photo-backed header for inner pages. The brush word sits behind the title as texture. */
export function PageHero({ mediaId, title, lede, brushWord, children, position = "center" }: Props) {
  return (
    <section className="page-hero">
      <Img id={mediaId} alt="" priority className="page-hero-img" style={{ objectPosition: position }} />
      <div className="page-hero-shade" aria-hidden="true" />
      {brushWord && (
        <p className="page-hero-brush brush" aria-hidden="true">
          {brushWord}
        </p>
      )}
      <div className="wrap page-hero-content">
        <h1>{title}</h1>
        {lede && <p className="lede">{lede}</p>}
        {children}
      </div>
    </section>
  );
}
