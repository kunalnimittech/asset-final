import { Router } from "express";
import * as technicians from "./technician.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

// /api/technicians — the directory of people who fix things.
// Reading it is also what the complaint's "send for repair" picker needs.
const router = Router();

router.use(requireAuth);

router.get("/", requirePermission("technicians.view", "technicians.manage", "complaints.assign"), async (_req, res) => res.json(await technicians.list()));
router.post("/", requirePermission("technicians.manage"), async (req, res) => res.status(201).json(await technicians.create(req.body, req.user)));
router.patch("/:id", requirePermission("technicians.manage"), async (req, res) => res.json(await technicians.update(req.params.id, req.body, req.user)));
router.delete("/:id", requirePermission("technicians.manage"), async (req, res) => {
  await technicians.remove(req.params.id);
  res.status(204).end();
});

export default router;
