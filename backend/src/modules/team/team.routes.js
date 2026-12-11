import { Router } from "express";
import * as team from "./team.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ROLES } from "../../constants/roles.js";

// /api/team — a manager's own people, and the invitations between them.
//
// Most of it is managers only, and the role check is the whole rule: only a
// manager has anyone reporting to them, and /team/:id refuses anybody who
// doesn't report to the caller.
//
// The three routes under "waiting on me" are the exception. An invitation is
// answered by the person who was asked, who is usually an employee, so those
// are open to anyone signed in and each one checks the invitation is theirs.
const router = Router();
const manager = requireRole(ROLES.MANAGER);

router.use(requireAuth);

// ---- Anybody signed in: what has been asked of me
router.get("/invites/mine", async (req, res) => res.json(await team.waitingFor(req.user)));
router.post("/invites/:id/accept", async (req, res) => res.json(await team.accept(req.user, req.params.id)));
router.post("/invites/:id/decline", async (req, res) => res.json(await team.decline(req.user, req.params.id)));

// ---- Managers: inviting, and taking an invitation back
router.get("/invitable", manager, async (req, res) => res.json(await team.invitable(req.user)));
router.get("/invites", manager, async (req, res) => res.json(await team.sent(req.user)));
router.post("/invites", manager, async (req, res) => res.status(201).json(await team.invite(req.user, req.body ?? {})));
router.delete("/invites/:id", manager, async (req, res) => res.json(await team.withdraw(req.user, req.params.id)));

// ---- Managers: their own people. Last, so "/invitable" and "/invites" win.
router.get("/", manager, async (req, res) => res.json(await team.roster(req.user)));
router.get("/:id", manager, async (req, res) => res.json(await team.member(req.user, req.params.id)));

export default router;
