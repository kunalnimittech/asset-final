import { Router } from "express";
import * as permissions from "./permission.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";

// /api/permissions — Setup → Users → a person's permissions.
const router = Router();

router.use(requireAuth, requirePermission("permissions.manage"));

// The list of permissions and each role's defaults.
router.get("/", (_req, res) => res.json(permissions.catalog()));

// One person: what they have, where it comes from, recent changes.
router.get("/users/:id", async (req, res) => res.json(await permissions.forUser(req.params.id)));
// { on: true|false, until?: "2026-12-31" } — on or off for this person.
router.put("/users/:id/:key", async (req, res) => res.json(await permissions.set(req.params.id, req.params.key, req.body ?? {}, req.user)));
// Back to their role's defaults.
router.delete("/users/:id", async (req, res) => res.json(await permissions.reset(req.params.id, req.user)));

export default router;
