import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";

// GET /api/roles — the role list (for the admin's role picker and labels).
// Roles almost never change, so Redis keeps them for an hour.
const router = Router();

router.get("/", requireAuth, async (_req, res) => {
  const roles = await cached("roles", 3600, () =>
    prisma.role.findMany({
      where: { status: "Active" },
      orderBy: { id: "asc" },
      select: { key: true, name: true, description: true, dashboard: true, isSystem: true },
    }),
    { tags: [TAG.ROLES] },
  );
  res.json(roles);
});

export default router;
