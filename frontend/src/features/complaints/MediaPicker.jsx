import { useRef, useState } from "react";
import { Camera, Film, Upload, Video, X } from "lucide-react";
import { MAX_ATTACHMENTS, MEDIA_ACCEPT, UPLOAD_MAX_MB } from "../../queries/complaints";
import { fileSize } from "../../lib/format";
import { CameraCapture } from "./CameraCapture";
import { cameraSupported, shrinkPhoto } from "./media";

const ACCEPTED = MEDIA_ACCEPT.split(",");

/**
 * Photos and videos before they're sent: a tile per file with its preview,
 * size and (while sending) upload progress, and three ways to add one:
 * take a photo, record a video (in-page camera), or upload a file.
 * `files` = [{ file, preview, progress?, error? }]; `max` = how many may be added.
 */
export function MediaPicker({ files, onChange, disabled = false, max = MAX_ATTACHMENTS }) {
  const [problem, setProblem] = useState("");
  const [camera, setCamera] = useState(null); // "photo" | "video" | null
  const photoInput = useRef(null);
  const videoInput = useRef(null);

  const add = async (list) => {
    const skipped = [];
    const room = max - files.length;
    const ok = [];
    for (const original of list) {
      if (!ACCEPTED.includes(original.type)) {
        skipped.push(`${original.name}: not a photo or video`);
        continue;
      }
      const f = await shrinkPhoto(original);
      if (f.size > UPLOAD_MAX_MB * 1024 * 1024) {
        skipped.push(`${f.name}: over ${UPLOAD_MAX_MB} MB${f.type.startsWith("video/") ? " (record a shorter clip with Record video)" : ""}`);
        continue;
      }
      ok.push(f);
    }
    if (ok.length > room) skipped.push(`Only ${max} files per complaint`);
    setProblem(skipped.join(" · "));
    onChange([...files, ...ok.slice(0, Math.max(0, room)).map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
  };

  const remove = (i) => {
    URL.revokeObjectURL(files[i].preview);
    onChange(files.filter((_, j) => j !== i));
  };

  // In-page camera where the browser allows it; otherwise the phone's own camera.
  const open = (mode) => (cameraSupported() ? setCamera(mode) : (mode === "photo" ? photoInput : videoInput).current?.click());
  const pick = (e) => {
    add([...e.target.files]);
    e.target.value = "";
  };
  const full = files.length >= max;

  return (
    <div className="media">
      {files.length > 0 && (
        <ul className="media__grid">
          {files.map((f, i) => (
            <li key={f.preview} className="media__tile" data-error={f.error ? true : undefined}>
              {f.file.type.startsWith("video/") ? <video src={f.preview} muted playsInline preload="metadata" /> : <img src={f.preview} alt="" />}
              {f.file.type.startsWith("video/") && (
                <span className="media__badge" aria-hidden>
                  <Film size={12} strokeWidth={2} />
                </span>
              )}
              {!disabled && (
                <button type="button" className="media__remove" aria-label={`Remove ${f.file.name}`} onClick={() => remove(i)}>
                  <X size={14} strokeWidth={2} />
                </button>
              )}
              {f.progress !== undefined && !f.error && (
                <span className="media__progress" aria-hidden>
                  <span style={{ width: `${Math.round(f.progress * 100)}%` }} />
                </span>
              )}
              <span className="media__meta">{f.error ? f.error : `${fileSize(f.file.size)}${f.progress === 1 ? " · sent" : ""}`}</span>
            </li>
          ))}
        </ul>
      )}

      {!full && !disabled && (
        <div className="media__add-row">
          <button type="button" className="media__add" onClick={() => open("photo")}>
            <Camera size={20} strokeWidth={1.75} />
            <span>Take photo</span>
          </button>
          <button type="button" className="media__add" onClick={() => open("video")}>
            <Video size={20} strokeWidth={1.75} />
            <span>Record video</span>
          </button>
          <label className="media__add">
            <Upload size={20} strokeWidth={1.75} />
            <span>Upload</span>
            <input type="file" accept={MEDIA_ACCEPT} multiple className="media__file" onChange={pick} />
          </label>
          {/* Without the in-page camera (plain http): the device's own camera app */}
          <input ref={photoInput} type="file" accept="image/*" capture="environment" className="media__file" tabIndex={-1} aria-hidden onChange={pick} />
          <input ref={videoInput} type="file" accept="video/*" capture="environment" className="media__file" tabIndex={-1} aria-hidden onChange={pick} />
        </div>
      )}

      <p className="form-hint">
        {problem ? <span className="text-warn">{problem}</span> : `Up to ${max} ${max === 1 ? "file" : "files"}, ${UPLOAD_MAX_MB} MB each. Videos up to 25 seconds.`}
      </p>

      {camera && <CameraCapture mode={camera} onCapture={(file) => add([file])} onClose={() => setCamera(null)} />}
    </div>
  );
}
