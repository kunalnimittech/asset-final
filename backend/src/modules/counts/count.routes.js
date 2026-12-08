import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";
import { ROLES } from "../../constants/roles.js";

// GET /api/counts — the small number beside each menu item: how many things
// are waiting on *you*. Keyed by the module keys in frontend/src/lib/access.js,
// so the sidebar can read them straight off.
//
// Counts only, no rows: the whole answer is four integers, cached for a
// minute and dropped the moment a request or complaint changes.

const TTL = 60;
const OPEN_REQUESTS = ["In review", "Awaiting stock"];

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const user = req.user;
  const routes = can(user, "requests.route");
  const restocks = can(user, "requests.restock") || can(user, "inventory.view");
  const manager = user.role === ROLES.MANAGER;

  const counts = await cached(
    `counts:v2:${user.id}:${[routes, restocks, manager].map(Number).join("")}`,
    TTL,
    async () => {
      const [approvals, review, inventory, unread] = await Promise.all([
        // With the admin: not sent to a manager yet, or raised by a manager.
        routes
          ? prisma.assetRequest.count({ where: { OR: [{ status: "Submitted" }, { status: "In review", reportingToId: null }] } })
          : 0,
        // Sent to this manager and still waiting on them.
        manager ? prisma.assetRequest.count({ where: { reportingToId: user.id, status: "In review" } }) : 0,
        // Lines a manager asked stock for.
        restocks
          ? prisma.requestItem.count({ where: { itemStatus: "Awaiting stock", request: { status: { in: OPEN_REQUESTS } } } })
          : 0,
        // News they haven't opened yet, split by what it's about. Opening the
        // request or complaint clears its own, so these behave like a "new"
        // badge rather than a queue.
        prisma.notification.groupBy({ by: ["kind"], where: { userId: user.id, readAt: null }, _count: { _all: true } }),
      ]);
      const unreadOf = (kind) => unread.find((u) => u.kind === kind)?._count._all ?? 0;
      return { approvals, review, inventory, complaints: unreadOf("complaint"), requests: unreadOf("request") };
    },
    { tags: [TAG.REQUESTS, TAG.COMPLAINTS, TAG.NOTIFICATIONS] },
  );

  res.json(counts);
});

export default router;
