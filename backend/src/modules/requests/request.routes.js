import { Router } from "express";
import * as requestService from "./request.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { CAN_RAISE_REQUEST, ROLES } from "../../constants/roles.js";

// /api/requests — asset requests. Roles match the Requests row in
// frontend/src/lib/access.js; the service adds the "own records only" filter.
const router = Router();

router.use(requireAuth, requireRole(ROLES.ADMIN, ROLES.EMPLOYEE, ROLES.PROCURER, ROLES.ASSET_MANAGER));

router.get("/", async (req, res) => res.json(await requestService.list(req.user)));
router.get("/:id", async (req, res) => res.json(await requestService.getById(req.params.id, req.user)));
router.post("/", requireRole(...CAN_RAISE_REQUEST), async (req, res) =>
  res.status(201).json(await requestService.create(req.user, req.body)),
);

export default router;
