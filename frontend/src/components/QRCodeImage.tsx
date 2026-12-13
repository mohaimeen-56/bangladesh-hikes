import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QRCodeImage({ text, size = 168, label }: { text: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: "#0A1B33", light: "#F3EAD8" } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [text, size]);

  return src ? (
    <img src={src} width={size} height={size} alt={label} className="qr" />
  ) : (
    <div className="qr qr-empty" style={{ width: size, height: size }} aria-hidden="true" />
  );
}
