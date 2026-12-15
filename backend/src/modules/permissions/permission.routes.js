import { Router } from "express";
import * as permissions from "./permission.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";


const router = Router();

router.use(requireAuth, requirePermission("permissions.manage"));


router.get("/", (_req, res) => res.json(permissions.catalog()));


router.get("/users/:id", async (req, res) => res.json(await permissions.forUser(req.params.id)));

router.put("/users/:id/:key", async (req, res) => res.json(await permissions.set(req.params.id, req.params.key, req.body ?? {}, req.user)));

router.delete("/users/:id", async (req, res) => res.json(await permissions.reset(req.params.id, req.user)));

export default router;
