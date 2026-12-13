import type { ReactNode } from "react";

import { Img } from "../../components/Img";

interface Props {
  mediaId: string;
  word: string;
  caption: string;
  children: ReactNode;
}

export function AuthLayout({ mediaId, word, caption, children }: Props) {
  return (
    <div className="auth">
      <div className="auth-media" aria-hidden="true">
        <Img id={mediaId} alt="" priority sizes="50vw" />
        <div className="auth-media-shade" />
        <p className="auth-word brush">{word}</p>
        <p className="auth-caption">{caption}</p>
      </div>
      <div className="auth-panel paper">
        <div className="auth-inner">{children}</div>
      </div>
    </div>
  );
}
