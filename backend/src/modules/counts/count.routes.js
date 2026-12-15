import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";
import { ROLES } from "../../constants/roles.js";








const TTL = 60;
const OPEN_REQUESTS = ["In review", "Awaiting stock"];

const LIVE_WORK = ["Open", "In progress", "On hold"];


const LIVE_BILLS = ["Draft", "Awaiting approval", "Approved", "Rejected"];

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const user = req.user;
  const routes = can(user, "requests.route");
  const restocks = can(user, "requests.restock") || can(user, "inventory.view");
  const manager = user.role === ROLES.MANAGER;
  
  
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
        
        routes
          ? prisma.assetRequest.count({ where: { OR: [{ status: "Submitted" }, { status: "In review", reportingToId: null }] } })
          : 0,
        
        manager ? prisma.assetRequest.count({ where: { reportingToId: user.id, status: "In review" } }) : 0,
        
        restocks
          ? prisma.requestItem.count({ where: { itemStatus: "Awaiting stock", request: { status: { in: OPEN_REQUESTS } } } })
          : 0,
        
        
        allWork || ownWork || manager
          ? prisma.workOrder.count({
              where: {
                status: { in: LIVE_WORK },
                ...(allWork ? {} : { OR: [{ assigneeId: user.id }, ...(manager ? [{ complaint: { raisedBy: { reportingToId: user.id } } }] : [])] }),
              },
            })
          : 0,
        
        
        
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
