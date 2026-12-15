import { Router } from "express";
import * as team from "./team.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ROLES } from "../../constants/roles.js";










const router = Router();
const manager = requireRole(ROLES.MANAGER);

router.use(requireAuth);


router.get("/invites/mine", async (req, res) => res.json(await team.waitingFor(req.user)));
router.post("/invites/:id/accept", async (req, res) => res.json(await team.accept(req.user, req.params.id)));
router.post("/invites/:id/decline", async (req, res) => res.json(await team.decline(req.user, req.params.id)));


router.get("/invitable", manager, async (req, res) => res.json(await team.invitable(req.user)));
router.get("/invites", manager, async (req, res) => res.json(await team.sent(req.user)));
router.post("/invites", manager, async (req, res) => res.status(201).json(await team.invite(req.user, req.body ?? {})));
router.delete("/invites/:id", manager, async (req, res) => res.json(await team.withdraw(req.user, req.params.id)));


router.get("/", manager, async (req, res) => res.json(await team.roster(req.user)));
router.get("/:id", manager, async (req, res) => res.json(await team.member(req.user, req.params.id)));

export default router;
