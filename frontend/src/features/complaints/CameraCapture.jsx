import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Circle,
  RefreshCcw,
  RotateCcw,
  Square,
  Video,
  X,
} from "lucide-react";
import { UPLOAD_MAX_MB } from "../../queries/complaints";

// Take a photo or record a short video right here, with the phone's back
// camera or the laptop's webcam (getUserMedia + MediaRecorder).
//
// Why not the phone's own camera app: a 10-second phone video is 20 MB or
// more, far over the 4 MB an upload may be. Recording here sets the bitrate,
// so a clip of up to MAX_SECONDS stays under the limit.

const ICON = { size: 16, strokeWidth: 1.75 };
const MAX_SECONDS = 25;
// ~1 Mbit/s video + 64 kbit/s sound ≈ 135 KB a second: 25 s ≈ 3.3 MB.
const VIDEO_BITS = 1_000_000;
const AUDIO_BITS = 64_000;
const MAX_SIDE = 1920; // photos: longest side in pixels

// The first recording format this browser can make that the server accepts.
const RECORD_TYPES = [
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
const recordType = () =>
  typeof MediaRecorder === "undefined"
    ? null
    : (RECORD_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null);

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
const clock = (s) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

/** A full-screen camera: `mode` "photo" | "video". `onCapture(file)` gets the result. */
export function CameraCapture({
  mode: startMode = "photo",
  onCapture,
  onClose,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const [mode, setMode] = useState(startMode);
  const [facing, setFacing] = useState("environment");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null); // { file, url }
  const [attempt, setAttempt] = useState(0); // "Try again" restarts the camera

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  // Start (or restart) the camera: on open, on a front/back switch, after a retake.
  useEffect(() => {
    if (result) return undefined;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: mode === "video",
      })
      .then((stream) => {
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.play().catch(() => {});
        }
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err?.name === "NotAllowedError"
            ? "Camera access was blocked. Allow it in the browser's address bar, then try again."
            : err?.name === "NotFoundError"
              ? "No camera found on this device."
              : "Couldn't start the camera. Try again, or upload a file instead.",
        );
      });
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facing, mode, result, attempt, stopStream]);

  // Esc closes; the recording timer stops itself at MAX_SECONDS.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!recording) return undefined;
    const started = Date.now();
    const t = setInterval(() => {
      const s = (Date.now() - started) / 1000;
      setElapsed(s);
      if (s >= MAX_SECONDS) recorderRef.current?.stop();
    }, 200);
    return () => clearInterval(t);
  }, [recording]);

  // Free the preview when it's replaced or the camera closes.
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  const snap = () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return setError("Couldn't take the photo. Try again.");
        const file = new File([blob], `photo-${stamp()}.jpg`, {
          type: "image/jpeg",
        });
        stopStream();
        setResult({ file, url: URL.createObjectURL(file) });
      },
      "image/jpeg",
      0.85,
    );
  };

  const record = () => {
    const type = recordType();
    if (!type || !streamRef.current)
      return setError(
        "This browser can't record video. Upload a file instead.",
      );
    const chunks = [];
    const recorder = new MediaRecorder(streamRef.current, {
      mimeType: type,
      videoBitsPerSecond: VIDEO_BITS,
      audioBitsPerSecond: AUDIO_BITS,
    });
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      setRecording(false);
      const base = type.split(";")[0]; // "video/webm" — what the server checks
      const file = new File(
        chunks,
        `video-${stamp()}.${base === "video/mp4" ? "mp4" : "webm"}`,
        { type: base },
      );
      stopStream();
      if (file.size > UPLOAD_MAX_MB * 1024 * 1024) {
        setError(
          `That clip came out over ${UPLOAD_MAX_MB} MB. Record a shorter one.`,
        );
        setResult(null);
        return;
      }
      setResult({ file, url: URL.createObjectURL(file) });
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    setElapsed(0);
    setRecording(true);
  };

  const use = () => {
    onCapture(result.file);
    onClose();
  };

  return (
    <div
      className="cam"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "photo" ? "Take a photo" : "Record a video"}
    >
      <div className="cam__bar">
        <div
          className="kind-switch cam__modes"
          role="radiogroup"
          aria-label="Photo or video"
        >
          {[
            { id: "photo", label: "Photo", Icon: Camera },
            { id: "video", label: "Video", Icon: Video },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              aria-selected={mode === id}
              disabled={recording}
              onClick={() => {
                setResult(null);
                setError("");
                setMode(id);
              }}
            >
              <Icon {...ICON} />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="cam__icon"
          aria-label="Close camera"
          onClick={onClose}
        >
          <X size={20} strokeWidth={1.75} />
        </button>
      </div>

      <div className="cam__stage">
        {result ? (
          mode === "photo" ? (
            <img src={result.url} alt="The photo you took" />
          ) : (
            <video src={result.url} controls playsInline />
          )
        ) : (
          <video
            ref={videoRef}
            muted
            playsInline
            data-mirror={facing === "user" || undefined}
          />
        )}
        {!result && !ready && !error && (
          <p className="cam__note">Starting the camera…</p>
        )}
        {error && (
          <div className="cam__note cam__note--bad">
            <p>{error}</p>
            <button
              type="button"
              className="btn btn--compact"
              onClick={() => {
                setError("");
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {recording && (
          <span className="cam__timer" aria-live="polite">
            <span className="cam__rec" aria-hidden />
            {clock(elapsed)} / {clock(MAX_SECONDS)}
          </span>
        )}
      </div>

      <div className="cam__controls">
        {result ? (
          <>
            <button
              type="button"
              className="btn cam__wide"
              onClick={() => {
                setError("");
                setResult(null);
              }}
            >
              <RotateCcw {...ICON} />
              Retake
            </button>
            <button
              type="button"
              className="btn btn--primary cam__wide"
              onClick={use}
            >
              Use this {mode === "photo" ? "photo" : "video"}
            </button>
          </>
        ) : (
          <>
            <span className="cam__side" />
            {mode === "photo" ? (
              <button
                type="button"
                className="cam__shutter"
                aria-label="Take photo"
                disabled={!ready}
                onClick={snap}
              />
            ) : (
              <button
                type="button"
                className="cam__shutter cam__shutter--video"
                data-recording={recording || undefined}
                aria-label={recording ? "Stop recording" : "Start recording"}
                disabled={!ready}
                onClick={() =>
                  recording ? recorderRef.current?.stop() : record()
                }
              >
                {recording ? (
                  <Square size={22} fill="currentColor" strokeWidth={0} />
                ) : (
                  <Circle size={30} fill="currentColor" strokeWidth={0} />
                )}
              </button>
            )}
            <span className="cam__side">
              <button
                type="button"
                className="cam__icon"
                aria-label="Switch camera"
                disabled={recording}
                onClick={() => {
                  setError("");
                  setFacing((f) => (f === "user" ? "environment" : "user"));
                }}
              >
                <RefreshCcw size={20} strokeWidth={1.75} />
              </button>
            </span>
          </>
        )}
      </div>
    </div>
  );
}
