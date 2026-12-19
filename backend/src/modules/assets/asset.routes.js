import { Router } from "express";
import * as assets from "./asset.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { canAny, requirePermission } from "../../lib/permissions.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES } from "../../constants/roles.js";



const router = Router();


const ASSET_PERMS = ["assets.view_all", "assets.manage", "assets.scan", "assets.labels", "inventory.view"];
router.use(requireAuth, (req, _res, next) => {
  if (req.user.role === ROLES.VENDOR && !canAny(req.user, ...ASSET_PERMS)) throw ApiError.forbidden();
  next();
});



router.get("/people", requirePermission("assets.manage", "requests.route", "users.manage", "complaints.assign", "workorders.manage"), async (_req, res) => res.json(await assets.people()));



router.get("/scan/:code", requirePermission("assets.scan"), async (req, res) => res.json(await assets.scan(req.params.code, req.user)));


router.get("/hardware", async (req, res) => res.json(await assets.hardwareList(req.user)));

router.post("/labels/printed", requirePermission("assets.labels"), async (req, res) => res.json(await assets.markLabelsPrinted(req.body?.ids)));

router.patch("/hardware/:id", requirePermission("assets.manage"), async (req, res) =>
  res.json(await assets.assignHardware(req.params.id, req.body?.assignedToId ?? null, req.user)),
);



router.get(
  "/given",
  (req, _res, next) => (req.user.role === ROLES.MANAGER ? next() : requirePermission("assets.view_all", "assets.manage", "assets.labels")(req, _res, next)),
  async (req, res) => res.json(await assets.givenOut(req.user)));
router.get("/team", requireRole(ROLES.MANAGER), async (req, res) => res.json(await assets.teamHoldings(req.user)));


router.get("/stock", requirePermission("inventory.view", "assets.view_all"), async (_req, res) => res.json(await assets.stockLevels()));


router.get("/software/mine", async (req, res) => res.json(await assets.mySoftware(req.user)));
router.get("/software/licenses", requirePermission("assets.view_all", "assets.manage", "assets.labels"), async (req, res) =>
  res.json(await assets.licenseList(req.user)),
);
router.post("/software/licenses/:id/seats", requirePermission("assets.manage"), async (req, res) =>
  res.status(201).json(await assets.assignSeat(req.params.id, req.body?.userId, req.user)),
);
router.delete("/software/seats/:seatId", requirePermission("assets.manage"), async (req, res) => {
  await assets.revokeSeat(req.params.seatId);
  res.status(204).end();
});

export default router;
