import { Router } from "express";
import * as notifications from "./notification.service.js";
import { requireAuth } from "../../middleware/auth.js";

// /api/notifications — the bell. Everyone sees only their own.
const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => res.json(await notifications.list(req.user)));
// { ids: [1, 2] } marks those, { link: "/complaints/7" } marks that page's,
// and an empty body marks everything as read.
router.post("/read", async (req, res) => res.json(await notifications.markRead(req.user, req.body ?? {})));

export default router;
