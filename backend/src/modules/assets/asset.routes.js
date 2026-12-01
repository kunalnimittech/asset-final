import { Router } from "express";
import * as assets from "./asset.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { ASSETS_ROLES, CAN_SCAN, MANAGES_ASSETS, ROLES, SEES_ALL_ASSETS } from "../../constants/roles.js";

// /api/assets — hardware (ASSET) and software (LICENSE + seats).
// Roles match the Assets row in frontend/src/lib/access.js.
const router = Router();

router.use(requireAuth, requireRole(...ASSETS_ROLES));

// Who can receive a laptop or a seat: active people, names only. Asset staff
// need this list, but /api/users (full records) stays admin-only.
router.get("/people", requireRole(...MANAGES_ASSETS), async (_req, res) => res.json(await assets.people()));

// Scan: what's printed on the label (barcode NT-… or asset number AST-…) ->
// everything about that asset. Only admin, manager, procurer, asset manager.
router.get("/scan/:code", requireRole(...CAN_SCAN), async (req, res) => res.json(await assets.scan(req.params.code, req.user)));

// Hardware: yours (employee) or everyone's (asset staff).
router.get("/hardware", async (req, res) => res.json(await assets.hardwareList(req.user)));
// { assignedToId: "<user id>" } to hand it over, { assignedToId: null } to take it back.
router.patch("/hardware/:id", requireRole(...MANAGES_ASSETS), async (req, res) =>
  res.json(await assets.assignHardware(req.params.id, req.body?.assignedToId ?? null, req.user)),
);

// What you handed out (manager: yours, incl. requests sent to you; asset staff:
// everyone's) and what your team holds now (manager only). No prices.
router.get("/given", requireRole(ROLES.MANAGER, ...SEES_ALL_ASSETS), async (req, res) => res.json(await assets.givenOut(req.user)));
router.get("/team", requireRole(ROLES.MANAGER), async (req, res) => res.json(await assets.teamHoldings(req.user)));

// Stock levels per product (Inventory page): available, in use, still wanted.
router.get("/stock", requireRole(...SEES_ALL_ASSETS), async (_req, res) => res.json(await assets.stockLevels()));

// Software: the seats you hold, and (asset staff) every licence with its holders.
router.get("/software/mine", async (req, res) => res.json(await assets.mySoftware(req.user)));
router.get("/software/licenses", requireRole(...SEES_ALL_ASSETS), async (req, res) =>
  res.json(await assets.licenseList(req.user)),
);
router.post("/software/licenses/:id/seats", requireRole(...MANAGES_ASSETS), async (req, res) =>
  res.status(201).json(await assets.assignSeat(req.params.id, req.body?.userId, req.user)),
);
router.delete("/software/seats/:seatId", requireRole(...MANAGES_ASSETS), async (req, res) => {
  await assets.revokeSeat(req.params.seatId);
  res.status(204).end();
});

export default router;
