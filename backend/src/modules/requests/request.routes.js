import { Router } from "express";
import * as requests from "./request.service.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { CAN_RAISE_REQUEST, ROLES } from "../../constants/roles.js";

// /api/requests — the request workflow (see request.service.js for the flow).
// Role checks here; "is this your request / are you its manager" checks in the service.
const router = Router();

router.use(requireAuth);

// Lists
router.get("/", requireRole(ROLES.ADMIN, ROLES.EMPLOYEE, ROLES.MANAGER, ROLES.PROCURER, ROLES.ASSET_MANAGER), async (req, res) =>
  res.json(await requests.list(req.user)),
);
router.get("/review", requireRole(ROLES.MANAGER), async (req, res) => res.json(await requests.reviewQueue(req.user)));
router.get("/stock-queue", requireRole(ROLES.ADMIN, ROLES.ASSET_MANAGER, ROLES.PROCURER, ROLES.TECHNICIAN), async (_req, res) =>
  res.json(await requests.stockQueue()),
);
router.get("/:id", async (req, res) => res.json(await requests.getById(req.params.id, req.user)));

// Employee raises
router.post("/", requireRole(...CAN_RAISE_REQUEST), async (req, res) => res.status(201).json(await requests.create(req.user, req.body)));

// Admin routes it to a manager
router.post("/:id/route", requireRole(ROLES.ADMIN), async (req, res) => {
  await requests.route(req.params.id, req.body?.managerId, req.user);
  res.status(204).end();
});

// Manager (or admin): reject
router.post("/:id/reject", async (req, res) => {
  await requests.reject(req.params.id, req.body?.reason, req.user);
  res.status(204).end();
});

// Per line: manager assigns from stock / asks the asset manager; asset manager restocks
router.post("/items/:itemId/assign", async (req, res) => res.json(await requests.assignFromStock(req.params.itemId, req.user, req.body?.assetIds)));
router.post("/items/:itemId/ask-stock", async (req, res) => {
  await requests.askForStock(req.params.itemId, req.body?.note, req.user);
  res.status(204).end();
});
router.post("/items/:itemId/restock", requireRole(ROLES.ADMIN, ROLES.ASSET_MANAGER), async (req, res) => {
  await requests.restock(req.params.itemId, req.body, req.user);
  res.status(204).end();
});

export default router;
