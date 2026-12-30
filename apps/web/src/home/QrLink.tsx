import { useEffect, useRef } from "react";
import QRCode from "qrcode";

// QR discreto hacia la UI móvil (/m/todos): centrado y pegado al borde inferior de la tarjeta.
export function QrLink({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) void QRCode.toCanvas(ref.current, url, { width: 84, margin: 1, color: { dark: "#9a9a9a", light: "#00000000" } });
  }, [url]);
  return (
    <div className="qr-box" title={url}>
      <canvas ref={ref} />
    </div>
  );
}
