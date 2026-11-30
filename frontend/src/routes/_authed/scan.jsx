import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, CameraOff, ScanQrCode } from "lucide-react";
import { guard } from "../../lib/guard";
import "../../features/requests/requests.css";
import "../../features/assets/assets.css";

export const Route = createFileRoute("/_authed/scan")({
  beforeLoad: guard("scan"),
  component: ScanPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/**
 * What a scan or a typed code means: our label link (…/asset/NT-…), a bare
 * barcode (NT-…), or an asset number (AST-…). Returns the code, or null.
 */
function codeFrom(text) {
  const t = String(text ?? "").trim();
  const fromUrl = t.match(/\/asset\/([A-Za-z0-9-]+)\/?$/);
  if (fromUrl) return fromUrl[1].toUpperCase();
  if (/^(NT|AST)-[A-Za-z0-9]+$/i.test(t)) return t.toUpperCase();
  return null;
}

/**
 * Scan an asset label. Three ways in:
 *  - the phone's own camera app (the QR is a link, so it opens the asset page directly)
 *  - this page's camera (browsers with the BarcodeDetector API: Chrome, Edge, Android)
 *  - typing the code, or a USB/Bluetooth barcode scanner (it types the code + Enter)
 */
function ScanPage() {
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState(null);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const canDetect = typeof window !== "undefined" && "BarcodeDetector" in window;

  const open = (text) => {
    const code = codeFrom(text);
    if (!code) {
      setProblem(`"${String(text).slice(0, 60)}" isn't an asset label. Codes look like NT-7K3M9QX2PA or AST-00012.`);
      return false;
    }
    navigate({ to: "/asset/$code", params: { code } });
    return true;
  };

  useEffect(() => {
    if (!scanning) return;
    let stream;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        const detector = new window.BarcodeDetector({ formats: ["qr_code", "code_128"] });
        const tick = async () => {
          if (stop) return;
          try {
            const found = await detector.detect(video);
            if (found[0]?.rawValue && open(found[0].rawValue)) return;
          } catch {
            /* a frame that couldn't be read; try the next one */
          }
          setTimeout(tick, 250);
        };
        tick();
      } catch {
        setProblem("Couldn't use the camera. Allow camera access, or type the code below.");
        setScanning(false);
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
    // open() only navigates; it doesn't need to restart the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  return (
    <>
      <div className="page-head">
        <h1>Scan</h1>
        <p>Scan an asset's QR label to see what it is, who has it, its warranty and its history.</p>
      </div>

      <div className="split">
        <section className="panel">
          <div className="panel__head">
            <h2>Camera</h2>
            <p>{canDetect ? "Point the camera at the label." : "This browser can't read QR codes itself — use your phone's camera app, it opens the asset directly."}</p>
          </div>
          <div className="panel__body scan-cam">
            {scanning ? (
              <>
                <video ref={videoRef} className="scan-cam__video" muted playsInline />
                <button type="button" className="btn" onClick={() => setScanning(false)}>
                  <CameraOff {...ICON} />
                  Stop
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                disabled={!canDetect}
                onClick={() => {
                  setProblem(null);
                  setScanning(true);
                }}
              >
                <Camera {...ICON} />
                Start camera
              </button>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2>Type or use a scanner</h2>
            <p>The code under the QR (NT-…) or the asset number (AST-…). A barcode scanner types it for you.</p>
          </div>
          <form
            className="panel__body form"
            onSubmit={(e) => {
              e.preventDefault();
              setProblem(null);
              open(typed);
            }}
          >
            <label className="form-field">
              <span>Code</span>
              <input autoFocus autoComplete="off" spellCheck={false} placeholder="NT-7K3M9QX2PA or AST-00012" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
            <button type="submit" className="btn btn--primary" disabled={!typed.trim()}>
              <ScanQrCode {...ICON} />
              Open asset
            </button>
          </form>
        </section>
      </div>

      {problem && (
        <p className="form-error" role="alert" style={{ marginTop: 20 }}>
          {problem}
        </p>
      )}
    </>
  );
}
