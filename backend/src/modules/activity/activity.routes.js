import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";

// GET /api/activity — "your recent activity", for the dashboard.
//
// Strictly this person's own: what they asked for, what they reported, the
// jobs handed to them, and the things handed over to them. No permission
// opens it up to anybody else's — an admin sees their own activity here and
// the whole org's work in the module pages.
//
// Four small queries, merged and cut to the newest few.

const TTL = 60;
const LIMIT = 8;
// At most this many of any one kind, so a batch of handovers on one day can't
// push everything else off the list. Topped back up to LIMIT below when the
// person simply has nothing else.
const PER_KIND = 3;

/**
 * Newest first, but mixed: take up to PER_KIND of each kind, then fill any
 * room that's left from what was passed over. Time order is kept throughout,
 * so the result still reads as a feed.
 */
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
  // The asset card lives behind the scan permission, so only offer the link
  // to somebody who can actually open it. Everyone else still sees the row.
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
        // Things handed to them. The asset may have moved on since, which is
        // why the row says whether they still hold it.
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
          // The row means "this came to you"; the chip says whether it still is.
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
