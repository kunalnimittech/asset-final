import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";
import { ROLES } from "../../constants/roles.js";
import { startOfDay } from "../maintenance/maintenance.service.js";








const TTL = 60;
const OPEN_REQUESTS = ["In review", "Awaiting stock"];

const LIVE_WORK = ["Open", "In progress", "On hold"];


const LIVE_BILLS = ["Draft", "Awaiting approval", "Approved", "Rejected"];


const LIVE_ORDERS = ["Draft", "Awaiting approval", "Approved", "Rejected", "With vendor", "Accepted", "Dispatched", "Partly received", "Received"];

const VENDOR_ORDERS = ["With vendor", "Accepted", "Dispatched", "Partly received"];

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
  
  const raisesOrders = can(user, "po.create");
  const approvesOrders = can(user, "po.approve");
  const seesOrders = raisesOrders || approvesOrders || can(user, "grn.receive") || can(user, "po.view");
  
  const isVendor = can(user, "po.own_view");
  
  const seesPm = can(user, "maintenance.view") || can(user, "maintenance.manage");

  const counts = await cached(
    `counts:v6:${user.id}:${[routes, restocks, manager, allWork, ownWork, seesBills, keepsBills, approvesBills, seesOrders, raisesOrders, approvesOrders, isVendor, seesPm].map(Number).join("")}`,
    TTL,
    async () => {
      const [approvals, review, inventory, workOrders, bills, orders, vendorOrders, maintenance, unread] = await Promise.all([
        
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
        
        
        seesOrders
          ? prisma.purchaseOrder.count({ where: approvesOrders && !raisesOrders ? { status: "Awaiting approval" } : { status: { in: LIVE_ORDERS } } })
          : 0,
        
        isVendor
          ? prisma.purchaseOrder.count({ where: { status: { in: VENDOR_ORDERS }, vendor: { userId: user.id, portalEnabled: true } } })
          : 0,
        
        seesPm
          ? prisma.maintenanceVisit.count({ where: { status: "Due", dueOn: { lte: startOfDay(new Date()) }, plan: { status: "Active" } } })
          : 0,
        prisma.notification.groupBy({ by: ["kind"], where: { userId: user.id, readAt: null }, _count: { _all: true } }),
      ]);
      const unreadOf = (kind) => unread.find((u) => u.kind === kind)?._count._all ?? 0;
      return {
        approvals,
        review,
        inventory,
        "work-orders": workOrders,
        bills,
        procurements: orders,
        "my-orders": vendorOrders,
        maintenance,
        complaints: unreadOf("complaint"),
        requests: unreadOf("request"),
      };
    },
    { tags: [TAG.REQUESTS, TAG.COMPLAINTS, TAG.NOTIFICATIONS, TAG.WORK_ORDERS, TAG.BILLS, TAG.ORDERS, TAG.MAINTENANCE] },
  );

  res.json(counts);
});

export default router;
