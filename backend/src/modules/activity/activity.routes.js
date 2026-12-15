import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";










const TTL = 60;
const LIMIT = 8;



const PER_KIND = 3;


function mix(items) {
  items.sort((a, b) => new Date(b.at) - new Date(a.at));
  const used = new Map();
  const keep = new Set();
  const over = [];
  for (const it of items) {
    const n = used.get(it.kind) ?? 0;
    if (n < PER_KIND) {
      used.set(it.kind, n + 1);
      keep.add(it);
    } else {
      over.push(it);
    }
  }
  for (const it of over) {
    if (keep.size >= LIMIT) break;
    keep.add(it);
  }
  return items.filter((it) => keep.has(it)).slice(0, LIMIT);
}

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const me = req.user.id;
  
  
  const opensAssets = can(req.user, "assets.scan");

  const rows = await cached(
    `activity:${me}:${Number(opensAssets)}`,
    TTL,
    async () => {
      const [requests, complaints, jobs, handovers] = await Promise.all([
        prisma.assetRequest.findMany({
          where: { requestedById: me },
          orderBy: { updatedAt: "desc" },
          take: LIMIT,
          select: { id: true, requestNo: true, status: true, stage: true, updatedAt: true, _count: { select: { items: true } } },
        }),
        prisma.complaint.findMany({
          where: { raisedById: me },
          orderBy: { updatedAt: "desc" },
          take: LIMIT,
          select: { id: true, complaintNo: true, title: true, itemLabel: true, status: true, updatedAt: true },
        }),
        prisma.workOrder.findMany({
          where: { assigneeId: me },
          orderBy: { updatedAt: "desc" },
          take: LIMIT,
          select: { id: true, workOrderNo: true, title: true, itemLabel: true, status: true, updatedAt: true },
        }),
        
        
        prisma.assetHistory.findMany({
          where: { toUserId: me },
          orderBy: { eventTime: "desc" },
          take: LIMIT,
          select: {
            id: true,
            eventTime: true,
            asset: {
              select: { id: true, assetNo: true, barcode: true, assignedToId: true, product: { select: { brand: true, productName: true } } },
            },
          },
        }),
      ]);

      const items = [
        ...requests.map((r) => ({
          kind: "request",
          id: r.id,
          title: r.requestNo,
          sub: `${r._count.items} ${r._count.items === 1 ? "item" : "items"} · ${r.stage}`,
          status: r.status,
          at: r.updatedAt,
          link: `/requests/${r.id}`,
        })),
        ...complaints.map((c) => ({
          kind: "complaint",
          id: c.id,
          title: c.title,
          sub: `${c.complaintNo} · ${c.itemLabel}`,
          status: c.status,
          at: c.updatedAt,
          link: `/complaints/${c.id}`,
        })),
        ...jobs.map((w) => ({
          kind: "work_order",
          id: w.id,
          title: w.title,
          sub: `${w.workOrderNo} · ${w.itemLabel}`,
          status: w.status,
          at: w.updatedAt,
          link: `/work-orders/${w.id}`,
        })),
        ...handovers.map((h) => ({
          kind: "asset",
          id: h.id,
          title: h.asset ? `${h.asset.product.brand} ${h.asset.product.productName}` : "An item",
          sub: h.asset?.assetNo ?? "Handed over",
          
          status: h.asset?.assignedToId === me ? "Yours" : "Returned",
          at: h.eventTime,
          link: opensAssets && h.asset?.barcode ? `/asset/${h.asset.barcode}` : null,
        })),
      ];

      return mix(items);
    },
    { tags: [TAG.REQUESTS, TAG.COMPLAINTS, TAG.WORK_ORDERS, TAG.INVENTORY] },
  );

  res.json(rows);
});

export default router;
