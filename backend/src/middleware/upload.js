import multer from "multer";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

// multer reads a multipart/form-data upload into memory (req.file.buffer);
// the service sends those bytes on to ImageKit. Nothing is written to disk,
// which also suits Vercel (its functions have no lasting disk).
//
// One file per request: Vercel refuses request bodies over 4.5 MB, so the app
// uploads a complaint's photos one at a time rather than all in one go.

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
export const DOCUMENT_TYPES = ["application/pdf"];

const media = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploadMaxMb * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, done) => {
    if (IMAGE_TYPES.includes(file.mimetype) || VIDEO_TYPES.includes(file.mimetype)) return done(null, true);
    done(ApiError.badRequest("Only photos (JPG, PNG, WebP, HEIC) and videos (MP4, WebM, MOV) can be attached"));
  },
});

// An invoice arrives either as a PDF from the service centre or as a photo of
// the paper one, so paperwork takes both — but never a video.
const paperwork = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploadMaxMb * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, done) => {
    if (IMAGE_TYPES.includes(file.mimetype) || DOCUMENT_TYPES.includes(file.mimetype)) return done(null, true);
    done(ApiError.badRequest("Attach the invoice as a PDF, or a photo of it (JPG, PNG, WebP, HEIC)"));
  },
});

/** Turn multer's own errors into plain 400s, whatever the upload was. */
const asBadRequest = (next, oneAtATime) => (err) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") return next(ApiError.badRequest(`That file is over ${env.uploadMaxMb} MB. Send a smaller one.`));
    if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") return next(ApiError.badRequest(oneAtATime));
    return next(ApiError.badRequest(err.message));
  }
  next(err);
};

/** One photo or video in the form field `field`, as req.file. Errors come back as 400s with a plain message. */
export const oneMedia = (field) => (req, res, next) =>
  media.single(field)(req, res, asBadRequest(next, "Send one photo or video at a time"));

/** One invoice (PDF or photo) in the form field `field`, as req.file. */
export const oneDocument = (field) => (req, res, next) =>
  paperwork.single(field)(req, res, asBadRequest(next, "Attach one file at a time"));
