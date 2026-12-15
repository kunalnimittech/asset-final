import { Router } from "express";
import * as notifications from "./notification.service.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";


const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => res.json(await notifications.list(req.user)));


router.post("/read", async (req, res) => res.json(await notifications.markRead(req.user, req.body ?? {})));


router.post("/announce", requirePermission("notices.send"), async (req, res) => res.status(201).json(await notifications.announce(req.user, req.body ?? {})));

export default router;
