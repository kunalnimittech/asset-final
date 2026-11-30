import { useEffect, useState } from "react";
import "./asset-label.css";

/**
 * The sticker for one asset: a QR code that opens the asset's page, plus the
 * asset number, product and serial in text for when there's no phone at hand.
 *
 * The QR holds a link (https://<site>/asset/NT-XXXXXXXXXX), so any phone's
 * camera app opens it directly; the app's own Scan page reads it too.
 */
function assetUrl(barcode) {
  return `${window.location.origin}/asset/${barcode}`;
}

export function AssetLabel({ asset }) {
  const [svg, setSvg] = useState(null);

  useEffect(() => {
    let live = true;
    // The QR library is only loaded on pages that print labels.
    import("qrcode").then(({ default: QR }) =>
      QR.toString(assetUrl(asset.barcode), { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then((s) => live && setSvg(s)),
    );
    return () => {
      live = false;
    };
  }, [asset.barcode]);

  return (
    <div className="asset-label">
      <div className="asset-label__qr" aria-label={`QR code for ${asset.assetNo}`} role="img" dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
      <div className="asset-label__text">
        <span className="asset-label__brand">NimitTech Assets</span>
        <strong className="asset-label__no">{asset.assetNo}</strong>
        <span className="asset-label__product">
          {asset.product.brand} {asset.product.productName}
        </span>
        {asset.serialNumber && <span className="asset-label__meta">S/N {asset.serialNumber}</span>}
        <span className="asset-label__meta asset-label__code">{asset.barcode}</span>
      </div>
    </div>
  );
}
