import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { cached, keys } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";

// GET /api/products — the catalog for the request product picker: hardware
// (Electronics) and software (licences), each with its category's kind.
// Everyone who can sign in may read it; it's cached in Redis for 10 minutes.
const router = Router();

router.get("/", requireAuth, async (_req, res) => {
  const products = await cached(keys.products(), 600, () =>
    prisma.product.findMany({
      where: { status: "Active" },
      orderBy: [{ categoryId: "asc" }, { subcategoryId: "asc" }, { brand: "asc" }, { productName: "asc" }],
      select: {
        id: true,
        brand: true,
        productName: true,
        model: true,
        unitPrice: true,
        specifications: true,
        imageUrl: true,
        subcategory: { select: { id: true, name: true } },
        category: { select: { name: true, kind: true } },
      },
    }),
  );
  res.json(products);
});

export default router;
