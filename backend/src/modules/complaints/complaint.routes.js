import { Router } from "express";
import * as complaints from "./complaint.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";
import { oneMedia } from "../../middleware/upload.js";



const router = Router();

router.use(requireAuth, requirePermission("complaints.create", "complaints.view_all", "complaints.manage", "complaints.assign"));

router.get("/", async (req, res) => res.json(await complaints.list(req.user)));

router.get("/my-items", async (req, res) => res.json(await complaints.myItems(req.user)));
router.post("/", requirePermission("complaints.create"), async (req, res) => res.status(201).json(await complaints.create(req.user, req.body)));
router.get("/:id", async (req, res) => res.json(await complaints.getById(req.params.id, req.user)));
router.patch("/:id", async (req, res) => res.json(await complaints.update(req.params.id, req.user, req.body)));




router.post("/:id/attachments", oneMedia("file"), async (req, res) =>
  res.status(201).json(await complaints.addAttachment(req.params.id, req.user, req.file)),
);
router.delete("/:id/attachments/:attachmentId", async (req, res) => {
  await complaints.removeAttachment(req.params.id, req.params.attachmentId, req.user);
  res.status(204).end();
});

export default router;
