import { Router } from "express";
import * as complaints from "./complaint.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { oneMedia } from "../../middleware/upload.js";
import { COMPLAINT_ROLES } from "../../constants/roles.js";

// /api/complaints — problems people report with their hardware or software.
// Who may see / change what is decided per complaint in the service.
const router = Router();

router.use(requireAuth, requireRole(...COMPLAINT_ROLES));

router.get("/", async (req, res) => res.json(await complaints.list(req.user)));
// Your laptops and software seats, for the form's "which one?" picker.
router.get("/my-items", async (req, res) => res.json(await complaints.myItems(req.user)));
router.post("/", async (req, res) => res.status(201).json(await complaints.create(req.user, req.body)));
router.get("/:id", async (req, res) => res.json(await complaints.getById(req.params.id, req.user)));
router.patch("/:id", async (req, res) => res.json(await complaints.update(req.params.id, req.user, req.body)));

// Photos and videos: multipart/form-data, one file per request in the field "file".
router.post("/:id/attachments", oneMedia("file"), async (req, res) =>
  res.status(201).json(await complaints.addAttachment(req.params.id, req.user, req.file)),
);
router.delete("/:id/attachments/:attachmentId", async (req, res) => {
  await complaints.removeAttachment(req.params.id, req.params.attachmentId, req.user);
  res.status(204).end();
});

export default router;
