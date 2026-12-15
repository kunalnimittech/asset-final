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
// Counts only, no rows: the whole answer is a handful of integers, cached for
// a minute and dropped the moment a request, complaint or work order changes.

const TTL = 60;
const OPEN_REQUESTS = ["In review", "Awaiting stock"];
// Work orders that are still somebody's problem (see work-order.service.js).
const LIVE_WORK = ["Open", "In progress", "On hold"];
// A bill nobody has finished with yet. Whoever only approves them sees the
// ones waiting on them, not the accountant's drafts.
const LIVE_BILLS = ["Draft", "Awaiting approval", "Approved", "Rejected"];

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const user = req.user;
  const routes = can(user, "requests.route");
  const restocks = can(user, "requests.restock") || can(user, "inventory.view");
  const manager = user.role === ROLES.MANAGER;
  // Whoever runs work orders counts every live job; a technician counts their
  // own; a manager counts their team's. Everybody else has none to count.
  const allWork = can(user, "workorders.manage") || can(user, "workorders.view_all");
  const ownWork = can(user, "workorders.work");
  const keepsBills = can(user, "bills.manage");
  const approvesBills = can(user, "bills.approve");
  const seesBills = keepsBills || approvesBills || can(user, "bills.view");

  const counts = await cached(
    `counts:v4:${user.id}:${[routes, restocks, manager, allWork, ownWork, seesBills, keepsBills, approvesBills].map(Number).join("")}`,
    TTL,
    async () => {
      const [approvals, review, inventory, workOrders, bills, unread] = await Promise.all([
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
        // Jobs waiting on them. This one is a real queue, not a "new" badge:
        // a technician's whole job list is what they still have to do.
        allWork || ownWork || manager
          ? prisma.workOrder.count({
              where: {
                status: { in: LIVE_WORK },
                ...(allWork ? {} : { OR: [{ assigneeId: user.id }, ...(manager ? [{ complaint: { raisedBy: { reportingToId: user.id } } }] : [])] }),
              },
            })
          : 0,
        // News they haven't opened yet, split by what it's about. Opening the
        // request or complaint clears its own, so these behave like a "new"
        // badge rather than a queue.
        seesBills
          ? prisma.bill.count({ where: approvesBills && !keepsBills ? { status: "Awaiting approval" } : { status: { in: LIVE_BILLS } } })
          : 0,
        prisma.notification.groupBy({ by: ["kind"], where: { userId: user.id, readAt: null }, _count: { _all: true } }),
      ]);
      const unreadOf = (kind) => unread.find((u) => u.kind === kind)?._count._all ?? 0;
      return { approvals, review, inventory, "work-orders": workOrders, bills, complaints: unreadOf("complaint"), requests: unreadOf("request") };
    },
    { tags: [TAG.REQUESTS, TAG.COMPLAINTS, TAG.NOTIFICATIONS, TAG.WORK_ORDERS, TAG.BILLS] },
  );

  res.json(counts);
});

export default router;
