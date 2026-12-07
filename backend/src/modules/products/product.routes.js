import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";

// GET /api/products — the catalog for the request product picker: hardware
// (Electronics) and software (licences), each with its category's kind.
// Everyone who can sign in may read it; it's cached in Redis for 10 minutes.
const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const products = await cached("catalog:products", 3600, () =>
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
    { tags: [TAG.CATALOG] },
  );
  // One cached copy for everyone; the price is taken out per person.
  res.json(can(req.user, "prices.view") ? products : products.map(({ unitPrice: _price, ...p }) => p));
});

export default router;
