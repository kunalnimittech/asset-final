import { useEffect, useState } from "react";

/**
 * A square QR for a path on this app. The library is loaded on demand, so a
 * page that never prints anything never pays for it.
 */
export function QrCode({ path, size = 92, label }) {
  const [svg, setSvg] = useState(null);
  const url = `${window.location.origin}${path}`;

  useEffect(() => {
    let live = true;
    import("qrcode").then(({ default: QR }) =>
      QR.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then((s) => live && setSvg(s)),
    );
    return () => {
      live = false;
    };
  }, [url]);

  return (
    <span
      className="qr"
      role="img"
      aria-label={label ?? `QR code for ${url}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
